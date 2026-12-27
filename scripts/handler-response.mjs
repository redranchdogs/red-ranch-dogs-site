export function createResponse() {
  const state = {
    headers: {},
    statusCode: 200
  };

  return {
    setHeader(key, value) {
      state.headers[key] = value;
    },
    status(code) {
      state.statusCode = code;
      return this;
    },
    json(body) {
      return {
        body,
        headers: state.headers,
        statusCode: state.statusCode
      };
    }
  };
}
