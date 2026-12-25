/**
 * The address of every painting beside this file, by its name. Vite gives each a name of its own that changes with the picture.
 * None may be packed into the script, however small: public/_headers lets the page fetch from its own site only.
 */
const files = import.meta.glob<string>("./*.webp", { eager: true, query: "?url&no-inline", import: "default" });

export const artUrl = (pic: string): string | undefined => files[`./${pic}.webp`];
