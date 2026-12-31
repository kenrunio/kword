// Tracked changes and comments. The engine keeps the review switches off until a module supplies
// the list of pending changes; its open (Apache 2.0) core exports the function that derives that
// list, so this module only connects the two.
import { collectReviewItems } from "@docx-editor.dev/core/store";
import type { EditorModule } from "@docx-editor.dev/core/contracts/modules";

export const reviewModule = {
  id: "ai-writer-review",
  review: {
    displayModes: ["all-markup", "simple-markup", "proposed", "original"],
    collectReviewItems,
    revisionItemsOfParagraph: (part: any, paragraphId: string) =>
      collectReviewItems({ storyPart: part } as any).filter((i: any) => i.kind === "revision" && i.ranges?.every((r: any) => r.start.paragraphId === paragraphId && r.end.paragraphId === paragraphId)),
  },
} as unknown as EditorModule;
