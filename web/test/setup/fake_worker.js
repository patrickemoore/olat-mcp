/** A student's Worker as the setup page's modules see it, answering from a table. */

/** @typedef {{ status?: number, body?: unknown }} Answer */
/** @typedef {{ method: string, url: string, headers: Record<string, string> }} Call */

export class FakeWorker {
  /** @param {Record<string, Answer | Error>} answers keyed by "METHOD url" */
  constructor(answers) {
    this.answers = answers;
    /** @type {Call[]} */
    this.calls = [];
    /** @type {typeof fetch} */
    this.fetch = async (input, init = {}) => {
      const method = init.method ?? "GET";
      const url = String(input);
      this.calls.push({ method, url, headers: /** @type {any} */ (init.headers ?? {}) });
      const answer = this.answers[`${method} ${url}`] ?? { status: 404 };
      if (answer instanceof Error) {
        throw answer;
      }
      const body = answer.body === undefined ? null : JSON.stringify(answer.body);
      return new Response(body, { status: answer.status ?? 200 });
    };
  }
}
