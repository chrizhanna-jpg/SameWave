import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Scrim } from "@/components/Scrim";
import { Txt } from "@/components/Txt";
import { kinshipSecondsBetweenLine, type WaveKinship } from "@/core/waveKinship";
import { space } from "@/theme";

interface Props {
  kinship: WaveKinship;
  /**
   * Per-side date + country lines from {@link kinshipFactsLines}
   * (You first, then Them). Each entry renders on its own row.
   */
  facts: readonly string[] | null;
  /**
   * `photo` — dark Scrim over the Wave pair chrome (under Discover).
   * `sheet` — quiet text on the light Discover sheet.
   */
  surface?: "photo" | "sheet";
  style?: StyleProp<ViewStyle>;
}

/**
 * Persistent kinship readout for the Wave pair screen (under Discover).
 * Not used on Ripple received / Match offer views — splash celebration is
 * separate and Wave-only.
 */
export function WaveKinshipDetails({
  kinship,
  facts,
  surface = "photo",
  style,
}: Props) {
  const factLines = facts?.filter((line) => line.trim().length > 0) ?? [];
  const secondsLine = kinshipSecondsBetweenLine(kinship);

  const body = (
    <View style={styles.copy}>
      <Txt
        variant={surface === "photo" ? "body" : "body"}
        center
        tone={surface === "photo" ? "white" : "primary"}
        overPhoto={surface === "photo"}
        style={styles.headline}
      >
        {kinship.headline}
      </Txt>
      {kinship.placeNote ? (
        <Txt
          variant="quiet"
          center
          tone={surface === "photo" ? "white" : "secondary"}
          overPhoto={surface === "photo"}
          style={styles.note}
        >
          {kinship.placeNote}
        </Txt>
      ) : null}
      {secondsLine ? (
        <Txt
          variant="quiet"
          center
          tone={surface === "photo" ? "white" : "secondary"}
          overPhoto={surface === "photo"}
          style={styles.note}
        >
          {secondsLine}
        </Txt>
      ) : null}
      {factLines.length > 0 ? (
        <View style={styles.facts}>
          {factLines.map((line, index) => (
            <Txt
              key={`fact-${index}`}
              variant="quiet"
              center
              tone={surface === "photo" ? "white" : "secondary"}
              overPhoto={surface === "photo"}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              ellipsizeMode="tail"
              style={styles.factLine}
            >
              {line}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );

  if (surface === "sheet") {
    return <View style={[styles.sheet, style]}>{body}</View>;
  }

  return <Scrim style={[styles.photo, style]}>{body}</Scrim>;
}

const styles = StyleSheet.create({
  photo: { marginBottom: space.sm, paddingVertical: space.xs },
  sheet: { marginBottom: space.md, gap: 2 },
  copy: {
    alignItems: "center",
    alignSelf: "stretch",
    gap: 2,
    paddingHorizontal: space.sm,
  },
  headline: { textAlign: "center" },
  note: { opacity: 0.9 },
  facts: {
    alignSelf: "stretch",
    marginTop: 2,
    gap: 1,
    opacity: 0.8,
  },
  factLine: {
    alignSelf: "stretch",
    textAlign: "center",
  },
});
