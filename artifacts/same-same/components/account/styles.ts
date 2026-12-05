import { StyleSheet } from "react-native";

import { colors, radius, space } from "@/theme";

export const accountListStyles = StyleSheet.create({
  card: { marginBottom: space.md },
  cardPad: { paddingHorizontal: space.lg, paddingVertical: space.lg },
  empty: { marginTop: space.md },
  pairList: { marginTop: space.md, gap: space.sm },
  pairRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
  },
  pairThumbsWrap: { position: "relative", flex: 1 },
  pairThumbs: { flexDirection: "row", gap: space.xs },
  pairThumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  pairActions: { marginLeft: "auto", alignItems: "flex-end", gap: space.xs },
  pairBusy: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.sm,
    backgroundColor: colors.scrim,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: { marginTop: space.sm },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginTop: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  menuFill: { flex: 1 },
});