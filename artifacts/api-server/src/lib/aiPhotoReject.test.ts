import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AI_PHOTO_REJECT_ERROR,
  shouldRejectAiPhotoBytes,
} from "./aiPhotoReject";

test("server rejects JPEG/ASCII that embeds trainedAlgorithmicMedia or Midjourney", () => {
  assert.equal(shouldRejectAiPhotoBytes("ordinary jpeg header Canon EOS"), false);
  assert.equal(
    shouldRejectAiPhotoBytes(
      "....DigitalSourceType=http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia....",
    ),
    true,
  );
  assert.equal(shouldRejectAiPhotoBytes("Software: Midjourney"), true);
  assert.equal(shouldRejectAiPhotoBytes(Buffer.from("ComfyUI workflow json")), true);
  assert.match(AI_PHOTO_REJECT_ERROR, /real moments/i);
});
