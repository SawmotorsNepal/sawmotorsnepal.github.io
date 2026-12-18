/**
 * Names a group as a piece of the machine for the spare parts pages: "engine", or "engine:head"
 * for a piece of the area "engine". Ignored everywhere else. See explorer.ts.
 */
export const piece = (id: string) => ({ piece: id });
