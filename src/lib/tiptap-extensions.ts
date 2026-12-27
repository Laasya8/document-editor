import { Extension, Mark, mergeAttributes } from "@tiptap/core";

export type TextAlignment = "left" | "center" | "right" | "justify";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    folioHighlight: {
      toggleHighlight: () => ReturnType;
    };
    folioTextAlign: {
      setTextAlign: (alignment: TextAlignment) => ReturnType;
    };
  }
}

export const FolioHighlight = Mark.create({
  name: "highlight",

  parseHTML() {
    return [{ tag: "mark" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      toggleHighlight:
        () =>
        ({ commands }) => {
          return commands.toggleMark(this.name);
        },
    };
  },
});

const ALIGNABLE_TYPES = ["paragraph", "heading"];

export const FolioTextAlign = Extension.create({
  name: "textAlign",

  addGlobalAttributes() {
    return [
      {
        types: ALIGNABLE_TYPES,
        attributes: {
          textAlign: {
            default: "left",
            parseHTML: (element) => {
              const raw = element.style.textAlign || "left";
              return ["left", "center", "right", "justify"].includes(raw)
                ? raw
                : "left";
            },
            renderHTML: (attributes) => {
              if (!attributes.textAlign || attributes.textAlign === "left") {
                return {};
              }
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setTextAlign:
        (alignment: TextAlignment) =>
        ({ commands }) => {
          return ALIGNABLE_TYPES.every((type) =>
            commands.updateAttributes(type, { textAlign: alignment })
          );
        },
    };
  },
});
