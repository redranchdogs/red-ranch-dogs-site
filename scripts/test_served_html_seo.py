import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from xml.sax.saxutils import escape


AUDITOR = Path(__file__).with_name("check-served-html-seo.py")
PRODUCTION_ORIGIN = "https://www.redranchdogs.com"
SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9"
VALID_SCHEMA = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage"}</script>'


def html_page(canonical, *, head="", body=""):
    return f'''<!doctype html><html><head>
        <TITLE>Public fixture &amp; details</TITLE>
        <META content='Public fixture description' NAME=description>
        <link href="{canonical}" rel="canonical">
        <meta content="Public fixture title" property="og:title">
        <meta property="og:description" content="Public fixture description">
        <meta property="og:type" content="website">
        <meta property="og:image" content="{PRODUCTION_ORIGIN}/fixture.png">
        <meta property="og:url" content="{canonical}">
        <meta property="og:site_name" content="Public fixture">
        {VALID_SCHEMA}
        {head}
        </head><body><h1>Public fixture</h1>{body}</body></html>'''


def urlset(urls):
    entries = "".join(f"<url><loc>{escape(url)}</loc></url>" for url in urls)
    return f'<urlset xmlns="{SITEMAP_NAMESPACE}">{entries}</urlset>'


def sitemap_index(*urls):
    entries = "".join(f"<sitemap><loc>{escape(url)}</loc></sitemap>" for url in urls)
    return f'<sitemapindex xmlns="{SITEMAP_NAMESPACE}">{entries}</sitemapindex>'


@contextmanager
def serve():
    responses = {}
    requests = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            requests.append(self.path)
            status, content_type, body, *extra_headers = responses.get(self.path, (404, "text/plain", "Missing fixture"))
            self.send_response(status)
            self.send_header("Content-Type", f"{content_type}; charset=utf-8")
            for header, value in extra_headers:
                self.send_header(header, value)
            self.end_headers()
            self.wfile.write(body.encode("utf-8"))

        def log_message(self, format, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        worker = Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}", responses, requests
        finally:
            server.shutdown()
            worker.join()


class ServedHtmlSeoTest(unittest.TestCase):
    def run_audit(self, origin, *, stdout=False):
        with tempfile.TemporaryDirectory() as directory:
            report_path = Path(directory) / "report.md"
            command = [sys.executable, str(AUDITOR), "--sitemap-url", f"{origin}/sitemap.xml"]
            if not stdout:
                command.extend(["--report", str(report_path)])
            result = subprocess.run(command, capture_output=True, text=True, timeout=15, check=False)
            if stdout:
                return result, result.stdout
            self.assertTrue(report_path.is_file(), f"Audit did not write its report.\n{result.stderr}")
            report = report_path.read_text(encoding="utf-8")
            return result, report

    def assert_page(self, report, route, *expected_words):
        rows = [line for line in report.splitlines() if line.startswith("|") and route in line]
        self.assertEqual(len(rows), 1, f"Expected one Markdown table row for {route}")
        for word in expected_words:
            self.assertIn(word.lower(), rows[0].lower())

    def test_audits_every_page_and_reports_issues_without_echoing_amounts(self):
        with serve() as (origin, responses, requests):
            routes = {
                "/clean-page": html_page(
                    f"{origin}/clean-page",
                    head='''<!-- Comment sample $9011 -->
                    <style>.fixture::before { content: "$9012"; }</style>
                    <script>const sample = "$9013"; location.href = "/script-executed";</script>
                    <script src="/script-loaded.js"></script>''',
                ),
                "/missing-fields": "<html><head><title>  </title></head><body>Public fixture</body></html>",
                "/malformed-jsonld": html_page(
                    f"{origin}/malformed-jsonld", head='<script type="application/ld+json">{"@context":</script>'
                ),
                "/empty-jsonld": html_page(
                    f"{origin}/empty-jsonld", head='<script type="application/ld+json">{}</script>'
                ),
                "/non-json-constant": html_page(
                    f"{origin}/non-json-constant", head='''<script type="application/ld+json">
                    {"@context":"https://schema.org","@type":"WebPage","position":NaN}</script>'''
                ),
                "/generic-shell": html_page(f"{origin}/"),
                "/body-amount": html_page(
                    f"{origin}/body-amount", body='<p>Fee &dollar;<span title="Public fixture">&nbsp;</span><strong>9021</strong></p>'
                ),
                "/metadata-amount": html_page(
                    f"{origin}/metadata-amount", head='<meta name="twitter:description" content="Fee &#36;9022">'
                ),
                "/noscript-amount": html_page(
                    f"{origin}/noscript-amount", body="<noscript><p>Fee &#x24;9023</p></noscript>"
                ),
                "/schema-amount": html_page(
                    f"{origin}/schema-amount", head=r'''<script type="application/ld+json">
                    {"@context":"https://schema.org","@type":"WebPage","name":"Fee \u00249024"}</script>'''
                ),
                "/numeric-schema-amount": html_page(
                    f"{origin}/numeric-schema-amount", head='''<script type="application/ld+json">
                    {"@context":"https://schema.org","@type":"Offer","price":9025,"priceCurrency":"USD"}</script>'''
                ),
                "/image-description-amount": html_page(
                    f"{origin}/image-description-amount", body='<img src="/fixture.png" alt="Fee USD 9026">'
                ),
                "/non-html-page": "Public fixture",
                "/missing-page": None,
            }
            for route, page in routes.items():
                if page is not None:
                    content_type = "text/plain" if route == "/non-html-page" else "text/html"
                    responses[route] = (200, content_type, page)
            responses["/sitemap.xml"] = (200, "application/xml", urlset(f"{origin}{route}" for route in routes))

            result, report = self.run_audit(origin)

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertEqual(Counter(requests), Counter(["/sitemap.xml", *routes]))
            self.assert_page(report, "/clean-page", "pass")
            self.assert_page(report, "/missing-fields", "fail", "title", "description", "canonical", "og:", "json-ld")
            self.assert_page(report, "/malformed-jsonld", "fail", "json-ld")
            self.assert_page(report, "/empty-jsonld", "fail", "json-ld")
            self.assert_page(report, "/non-json-constant", "fail", "json-ld")
            self.assert_page(report, "/generic-shell", "fail", "canonical", "og:url")
            self.assert_page(report, "/body-amount", "fail", "dollar amount in public text")
            self.assert_page(report, "/metadata-amount", "fail", "dollar amount in metadata")
            self.assert_page(report, "/noscript-amount", "fail", "dollar amount in public text")
            self.assert_page(report, "/schema-amount", "fail", "dollar amount in json-ld")
            self.assert_page(report, "/numeric-schema-amount", "fail", "dollar amount in json-ld")
            self.assert_page(report, "/image-description-amount", "fail", "dollar amount in public text")
            self.assert_page(report, "/non-html-page", "fail", "html")
            self.assert_page(report, "/missing-page", "fail", "404")
            for amount in ("9021", "9022", "9023", "9024", "9025", "9026"):
                self.assertNotIn(amount, report + result.stdout + result.stderr)

    def test_preview_fetches_production_sitemap_paths_on_preview_origin(self):
        with serve() as (origin, responses, requests):
            canonical = f"{PRODUCTION_ORIGIN}/preview-page"
            responses["/sitemap.xml"] = (
                200, "application/xml", sitemap_index(f"{PRODUCTION_ORIGIN}/sitemap-pages.xml")
            )
            responses["/sitemap-pages.xml"] = (200, "application/xml", urlset([canonical]))
            responses["/preview-page"] = (200, "text/html", html_page(canonical))

            result, report = self.run_audit(origin, stdout=True)

            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(requests, ["/sitemap.xml", "/sitemap-pages.xml", "/preview-page"])
            self.assert_page(report, "/preview-page", "pass")

    def test_off_origin_locations_are_reported_without_fetching_them(self):
        with serve() as (origin, responses, requests), serve() as (other_origin, _, other_requests):
            responses["/sitemap.xml"] = (200, "application/xml", urlset([f"{other_origin}/off-origin-page"]))

            result, report = self.run_audit(origin)

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertEqual(requests, ["/sitemap.xml"])
            self.assertEqual(other_requests, [])
            self.assert_page(report, "/sitemap.xml entry 1", "fail", "out-of-scope sitemap URL")

    def test_duplicate_and_redirected_sitemap_pages_fail(self):
        with serve() as (origin, responses, requests):
            responses["/sitemap.xml"] = (200, "application/xml", sitemap_index(
                f"{origin}/first.xml", f"{origin}/second.xml"
            ))
            responses["/first.xml"] = (200, "application/xml", urlset([f"{origin}/moved"]))
            responses["/second.xml"] = (200, "application/xml", urlset([f"{PRODUCTION_ORIGIN}/moved"]))
            responses["/moved"] = (308, "text/plain", "", ("Location", "/current"))
            responses["/current"] = (200, "text/html", html_page(f"{origin}/moved"))

            result, report = self.run_audit(origin)

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertEqual(Counter(requests), Counter(["/sitemap.xml", "/first.xml", "/second.xml", "/moved"]))
            self.assertIn("Duplicate sitemap URL /moved", report)
            self.assert_page(report, "/moved", "fail", "308")

    def test_canonical_and_open_graph_must_match_the_exact_route(self):
        with serve() as (origin, responses, _):
            responses["/sitemap.xml"] = (200, "application/xml", urlset([f"{origin}/fixture"]))
            responses["/fixture"] = (200, "text/html", html_page(f"{origin}/fixture/?redirected=true#details"))

            result, report = self.run_audit(origin)

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assert_page(report, "/fixture", "fail", "canonical", "og:url")

    def test_public_noindex_meta_and_http_headers_fail(self):
        with serve() as (origin, responses, _):
            route = f"{origin}/fixture"
            responses["/sitemap.xml"] = (200, "application/xml", urlset([route]))
            responses["/fixture"] = (200, "text/html", html_page(route, head='<meta name="robots" content="noindex">'), ("X-Robots-Tag", "Googlebot: noindex"))
            result, report = self.run_audit(origin)
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assert_page(report, "/fixture", "noindex meta tag", "noindex http header")

    def test_sitemap_http_failure_still_writes_a_report(self):
        with serve() as (origin, _, requests):
            result, report = self.run_audit(origin)

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertEqual(requests, ["/sitemap.xml"])
            self.assertIn("sitemap", report.lower())
            self.assertIn("404", report)


if __name__ == "__main__":
    unittest.main()
