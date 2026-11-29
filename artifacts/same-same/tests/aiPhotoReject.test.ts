import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AI_PHOTO_REJECT_MESSAGE,
  isAiDigitalSourceType,
  isAiSoftwareTag,
  shouldRejectAiPhoto,
} from "../core/aiPhotoReject";

test("rejects known AI Software tags; ignores ordinary cameras", () => {
  assert.equal(isAiSoftwareTag("Midjourney"), true);
  assert.equal(isAiSoftwareTag("Adobe Firefly 2.0"), true);
  assert.equal(isAiSoftwareTag("ComfyUI"), true);
  assert.equal(isAiSoftwareTag("Apple iPhone 15 Pro"), false);
  assert.equal(isAiSoftwareTag("Google Pixel 8"), false);
  assert.equal(isAiSoftwareTag(null), false);
});

test("rejects IPTC / C2PA trainedAlgorithmicMedia markers", () => {
  assert.equal(
    isAiDigitalSourceType(
      "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
    ),
    true,
  );
  assert.equal(
    isAiDigitalSourceType("compositeWithTrainedAlgorithmicMedia"),
    true,
  );
  assert.equal(isAiDigitalSourceType("digitalCapture"), false);
});

test("shouldRejectAiPhoto uses Software and DigitalSourceType; not missing Make/Model", () => {
  assert.equal(
    shouldRejectAiPhoto({
      exif: { Make: undefined, Model: undefined },
    }),
    false,
    "missing Make/Model alone must not reject",
  );
  assert.equal(
    shouldRejectAiPhoto({
      exif: { Software: "Midjourney v6", Make: "Unknown" },
    }),
    true,
  );
  assert.equal(
    shouldRejectAiPhoto({
      digitalSourceType:
        "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
    }),
    true,
  );
  assert.equal(
    shouldRejectAiPhoto({
      exif: { Software: "Adobe Photoshop 25.0", Make: "Canon", Model: "EOS" },
    }),
    false,
    "ordinary editor without generative tag is allowed",
  );
  assert.match(AI_PHOTO_REJECT_MESSAGE, /real moments/i);
});
