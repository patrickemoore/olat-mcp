import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../../setup/js/google/api.js";
import { retry } from "../../setup/js/google/retry.js";

const sleep = async () => {};

test("retry tries again on errors a new project passes through", async () => {
  let calls = 0;
  const result = await retry(
    async () => {
      if (++calls < 3) {
        throw new ApiError(403, "not yet");
      }
      return "ok";
    },
    { sleep },
  );
  assert.equal(result, "ok");
});

test("retry gives up after the last try, and at once on other errors", async () => {
  await assert.rejects(
    retry(
      async () => {
        throw new ApiError(503, "down");
      },
      { tries: 2, sleep },
    ),
    /down/,
  );
  let calls = 0;
  await assert.rejects(
    retry(
      async () => {
        calls++;
        throw new Error("bug");
      },
      { sleep },
    ),
    /bug/,
  );
  assert.equal(calls, 1);
});
