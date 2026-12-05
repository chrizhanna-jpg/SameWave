import React, { useEffect, useState } from "react";

import { PhotoLocationRationaleModal } from "@/components/PhotoLocationRationaleModal";
import { subscribePhotoLocationRationaleVisible } from "@/device/photoLocationRationaleGate";

export function PhotoLocationRationaleHost() {
  const [visible, setVisible] = useState(false);

  useEffect(() => subscribePhotoLocationRationaleVisible(setVisible), []);

  return <PhotoLocationRationaleModal visible={visible} />;
}