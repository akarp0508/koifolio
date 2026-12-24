export const parseTags = (text: string): string[] => text.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean);
