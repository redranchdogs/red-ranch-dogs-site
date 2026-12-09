#!/usr/bin/env python3
"""Audit public sitemap pages as served to a crawler without executing JavaScript."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
from http.client import HTTPException
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import xml.etree.ElementTree as ET


LIVE_ORIGIN = "https://www.redranchdogs.com"
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
OG_FIELDS = ("og:title", "og:description", "og:type", "og:url", "og:image")
TEXT_ATTRIBUTES = ("alt", "aria-label", "aria-description", "title", "placeholder", "label", "summary")
PRICE_KEYS = {"price", "lowprice", "highprice", "minprice", "maxprice", "pricerange"}
USD = r"(?:USD|US\s*Dollars?|U\.\s*S\.\s*Dollars?|Dollars?)"
NUMBER = r"(?:\d+(?:[.,]\d+)*|[.,]\d+)"
DOLLAR_AMOUNT = re.compile(
    rf"(?:\$|\bUSD\b)\s*{NUMBER}|{NUMBER}\s*(?:\$|\b{USD}\b)", re.IGNORECASE
)


class AuditError(Exception):
    """A fixed, report-safe error message."""


def origin(url):
    parts = urlsplit(url)
    if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username is not None:
        raise ValueError("Expected an HTTP or HTTPS URL without credentials")
    if not re.fullmatch(r"[a-z0-9.:-]+", parts.hostname) or re.search(r"[\x00-\x20\x7f]", url):
        raise ValueError("Invalid URL characters")
    port = parts.port
    hostname = f"[{parts.hostname}]" if ":" in parts.hostname else parts.hostname
    authority = f"{hostname}:{port}" if port and port != {"http": 80, "https": 443}[parts.scheme] else hostname
    return f"{parts.scheme}://{authority}"


def route_label(url):
    parts = urlsplit(url)
    path = quote(parts.path or "/", safe="/%:@-._~")
    return f"{path} (query omitted)" if parts.query else path


class SameOriginRedirect(HTTPRedirectHandler):
    def __init__(self, target_origin, follow_redirects):
        self.target_origin = target_origin
        self.follow_redirects = follow_redirects

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not self.follow_redirects:
            return None
        try:
            allowed = origin(newurl) == self.target_origin
        except ValueError:
            allowed = False
        if not allowed:
            raise AuditError("Redirect leaves the audit origin")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, target_origin, max_bytes, *, follow_redirects=True):
    request = Request(url, headers={"User-Agent": "RedRanchDogs-SEO-Audit/1.0", "Accept": "*/*"})
    opener = build_opener(SameOriginRedirect(target_origin, follow_redirects))
    with opener.open(request, timeout=12) as response:
        if response.status != 200:
            raise AuditError(f"Unexpected HTTP status {response.status}")
        data = response.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise AuditError("Response exceeds the audit size limit")
        if response.length:
            raise AuditError("Incomplete HTTP response")
        return data, response.headers


@dataclass
class PageResult:
    route: str
    status: str
    findings: tuple[str, ...]


def sitemap_target(location, target_origin):
    parts = urlsplit(location)
    if origin(location) not in {target_origin, LIVE_ORIGIN} or parts.fragment:
        raise ValueError("Invalid sitemap location")
    return f"{target_origin}{urlunsplit(('', '', parts.path or '/', parts.query, ''))}"


def read_sitemaps(sitemap_url, target_origin):
    pages, sitemap_errors = [], []
    pending = [sitemap_url]
    visited = set()
    seen_pages = set()
    while pending:
        url = pending.pop()
        if url in visited:
            continue
        visited.add(url)
        label = route_label(url)
        try:
            data, _ = fetch(url, target_origin, 50 * 1024 * 1024)
            root = ET.fromstring(data)
            namespace = SITEMAP_NS if root.tag.startswith(SITEMAP_NS) else ""
            kind = root.tag.removeprefix(namespace)
            if kind not in {"urlset", "sitemapindex"}:
                raise AuditError("Expected a sitemap urlset or sitemapindex")
            entries = root.findall(f"{namespace}{'url' if kind == 'urlset' else 'sitemap'}")
            if not entries:
                raise AuditError("Sitemap has no entries")
        except HTTPError as error:
            error.close()
            sitemap_errors.append(f"{label}: HTTP {error.code}")
            continue
        except AuditError as error:
            sitemap_errors.append(f"{label}: {error}")
            continue
        except (ET.ParseError, LookupError):
            sitemap_errors.append(f"{label}: Invalid sitemap XML")
            continue
        except (HTTPException, OSError, ValueError):
            sitemap_errors.append(f"{label}: Sitemap request failed")
            continue

        children = []
        for index, entry in enumerate(entries, 1):
            location = (entry.findtext(f"{namespace}loc") or "").strip()
            try:
                target = sitemap_target(location, target_origin)
            except ValueError:
                item = f"{label} entry {index}"
                if kind == "urlset":
                    pages.append(PageResult(item, "-", ("Invalid or out-of-scope sitemap URL",)))
                else:
                    sitemap_errors.append(f"{item}: Invalid or out-of-scope child sitemap URL")
                continue
            if kind == "urlset":
                if target in seen_pages:
                    sitemap_errors.append(f"{label} entry {index}: Duplicate sitemap URL {route_label(target)}")
                else:
                    seen_pages.add(target)
                    pages.append(target)
            else:
                children.append(target)
        pending.extend(reversed(children))
    if not pages and not sitemap_errors:
        sitemap_errors.append("Sitemap contains no page URLs")
    return pages, sitemap_errors


class PageHTML(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.in_head = False
        self.in_title = False
        self.template_depth = 0
        self.raw_tag = None
        self.schema = []
        self.title = []
        self.canonical = []
        self.meta = {}
        self.metadata_text = []
        self.public_text = []
        self.text_attributes = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "template":
            self.template_depth += 1
        if self.template_depth:
            return
        attrs = {key: value or "" for key, value in attrs}
        if tag in {"script", "style"}:
            self.raw_tag = tag
            if tag == "script" and attrs.get("type", "").strip().lower() == "application/ld+json":
                self.schema.append("")
                self.raw_tag = "jsonld"
            return
        if tag == "head":
            self.in_head = True
        if tag == "body":
            self.in_head = False
        if tag == "meta":
            key = (attrs.get("property") or attrs.get("name", "")).strip().lower()
            content = attrs.get("content", "").strip()
            if content:
                self.metadata_text.append(content)
                if self.in_head:
                    self.meta.setdefault(key, content)
        if self.in_head:
            if tag == "title":
                self.in_title = True
            if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
                self.canonical.append(attrs.get("href", "").strip())
        self.text_attributes.extend(attrs[key] for key in TEXT_ATTRIBUTES if key in attrs)
        if tag == "input" and attrs.get("type", "").lower() in {"button", "reset", "submit"}:
            self.text_attributes.append(attrs.get("value", ""))
        if tag in {"br", "dd", "div", "dt", "li", "p", "section", "td", "th"}:
            self.public_text.append("\n")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag == "template" and self.template_depth:
            self.template_depth -= 1
        if self.template_depth:
            return
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False
        if tag == "script" and self.raw_tag in {"script", "jsonld"}:
            self.raw_tag = None
        if tag == "style":
            self.raw_tag = None

    def handle_data(self, data):
        if self.template_depth:
            return
        if self.raw_tag == "jsonld":
            self.schema[-1] += data
        elif self.in_title:
            self.title.append(data)
        elif not self.raw_tag:
            self.public_text.append(data)


def has_dollars(value):
    return bool(DOLLAR_AMOUNT.search(unicodedata.normalize("NFKC", unescape(value))))


def schema_has_dollars(value, inherited_currency=""):
    if isinstance(value, str):
        return has_dollars(value)
    if isinstance(value, list):
        return any(schema_has_dollars(item, inherited_currency) for item in value)
    if not isinstance(value, dict):
        return False
    fields = {key.rsplit("/", 1)[-1].rsplit(":", 1)[-1].lower(): item for key, item in value.items()}
    currency = str(fields.get("pricecurrency", fields.get("currency", inherited_currency))).strip().upper()
    # A numeric schema price may encode its unit separately, or omit it entirely.
    money_keys = PRICE_KEYS if currency in {"", "USD"} else set()
    if currency == "USD":
        money_keys = money_keys | {"value", "minvalue", "maxvalue", "amount"}
    return any(key in fields and re.search(NUMBER, str(fields[key])) for key in money_keys) or any(
        has_dollars(key) or schema_has_dollars(item, currency) for key, item in value.items()
    )


def text_value(value):
    return isinstance(value, str) and bool(value.strip())


def valid_schema_node(value, has_context=False):
    if not isinstance(value, dict):
        return False
    if "@context" in value:
        context = value["@context"]
        contexts = context if isinstance(context, list) else [context]
        for item in contexts:
            if item is None:
                has_context = False
            elif text_value(item) or isinstance(item, dict):
                has_context = has_context or bool(item)
            else:
                return False
    if "@graph" in value:
        nodes = value["@graph"]
        return isinstance(nodes, list) and bool(nodes) and all(valid_schema_node(node, has_context) for node in nodes)
    types = value.get("@type", [])
    types = types if isinstance(types, list) else [types]
    identifier = value.get("@id")
    if not all(text_value(item) for item in types) or ("@id" in value and not text_value(identifier)):
        return False
    identifiers = types + ([identifier] if identifier else [])
    return bool(identifiers) and (has_context or all(":" in item for item in identifiers))


def reject_json_constant(_):
    raise ValueError("Non-JSON numeric constant")


def url_matches_route(value, url, target_origin):
    try:
        candidate, page = urlsplit(value), urlsplit(url)
        return (origin(value) in {LIVE_ORIGIN, target_origin} and not candidate.fragment
                and (candidate.path or "/", candidate.query) == (page.path or "/", page.query))
    except ValueError:
        return False


def check_html(html, url, target_origin):
    page = PageHTML(html)
    findings = []
    title = "".join(page.title)
    if not title.strip():
        findings.append("Missing title")
    if not page.meta.get("description"):
        findings.append("Missing meta description")
    if any(re.search(r"\bnoindex\b", value, re.IGNORECASE) for key, value in page.meta.items() if key in {"robots", "googlebot", "bingbot"}):
        findings.append("Public page has a noindex meta tag")
    if not any(page.canonical):
        findings.append("Missing canonical")
    elif len(page.canonical) != 1 or not url_matches_route(page.canonical[0], url, target_origin):
        findings.append("Canonical does not match sitemap page")
    findings.extend(f"Missing {field}" for field in OG_FIELDS if not page.meta.get(field))
    if page.meta.get("og:url") and not url_matches_route(page.meta["og:url"], url, target_origin):
        findings.append("og:url does not match sitemap page")
    if any(has_dollars(value) for value in ["".join(page.public_text), *page.text_attributes]):
        findings.append("Dollar amount in public text")
    if any(has_dollars(value) for value in [title, *page.metadata_text]):
        findings.append("Dollar amount in metadata")
    if not page.schema:
        findings.append("Missing JSON-LD")
    schema_price = False
    for index, source in enumerate(page.schema, 1):
        try:
            value = json.loads(source, parse_constant=reject_json_constant)
            nodes = value if isinstance(value, list) else [value]
            if not nodes or not all(valid_schema_node(node) for node in nodes):
                findings.append(f"Invalid JSON-LD structure in block {index}")
            schema_price |= schema_has_dollars(value)
        except (ValueError, RecursionError):
            findings.append(f"Invalid JSON-LD in block {index}")
            schema_price |= has_dollars(source)
    if schema_price:
        findings.append("Dollar amount in JSON-LD")
    return tuple(findings)


def audit_page(entry, target_origin):
    if isinstance(entry, PageResult):
        return entry
    route = route_label(entry)
    try:
        body, headers = fetch(entry, target_origin, 8 * 1024 * 1024, follow_redirects=False)
    except HTTPError as error:
        error.close()
        return PageResult(route, str(error.code), (f"HTTP {error.code}",))
    except AuditError as error:
        return PageResult(route, "-", (str(error),))
    except (HTTPException, OSError, ValueError):
        return PageResult(route, "-", ("Page request failed",))
    if headers.get_content_type() not in {"text/html", "application/xhtml+xml"}:
        return PageResult(route, "200", ("Response is not HTML",))
    try:
        html = body.decode(headers.get_content_charset() or "utf-8")
        findings = check_html(html, entry, target_origin)
        if any(re.search(r"\bnoindex\b", value, re.IGNORECASE) for value in headers.get_all("X-Robots-Tag", [])):
            findings += ("Public page has a noindex HTTP header",)
        return PageResult(route, "200", findings)
    except (UnicodeError, LookupError, ValueError, RecursionError):
        return PageResult(route, "200", ("Could not parse served HTML",))


def markdown_report(sitemap_url, results, sitemap_errors):
    failed = sum(bool(result.findings) for result in results)
    source = origin(sitemap_url) + route_label(sitemap_url)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    lines = [
        "# Served HTML SEO audit", "", f"Sitemap source `{source}`", f"\nChecked {now}.",
        f"\n{len(results)} sitemap pages checked. {len(results) - failed} passed, {failed} failed.",
    ]
    if sitemap_errors:
        lines.extend(["", "## Sitemap errors", "", *(f"- {message}" for message in sitemap_errors)])
    lines.extend(["", "| Sitemap page | HTTP | Result | Findings |", "| --- | --- | --- | --- |"])
    for result in results:
        outcome = "FAIL" if result.findings else "PASS"
        lines.append(f"| `{result.route}` | {result.status} | {outcome} | {', '.join(result.findings)} |")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sitemap-url", required=True, help="Live or preview sitemap URL")
    parser.add_argument("--report", type=Path, help="Markdown output path (default is stdout)")
    args = parser.parse_args()
    try:
        target_origin = origin(args.sitemap_url)
        parts = urlsplit(args.sitemap_url)
        if parts.query or parts.fragment:
            raise ValueError("Query strings and fragments are not supported")
    except ValueError:
        parser.error("--sitemap-url must be HTTP(S) without credentials, query strings, or fragments")
    sitemap_url = target_origin + (parts.path or "/")
    pages, sitemap_errors = read_sitemaps(sitemap_url, target_origin)
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda entry: audit_page(entry, target_origin), pages))
    report = markdown_report(sitemap_url, results, sitemap_errors)
    if args.report:
        args.report.write_text(report, encoding="utf-8")
        print(f"Served HTML SEO report written. {len(results)} sitemap pages checked.")
    else:
        sys.stdout.write(report)
    return int(bool(sitemap_errors or any(result.findings for result in results)))


if __name__ == "__main__":
    sys.exit(main())
