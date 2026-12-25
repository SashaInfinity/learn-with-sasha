/** Collision-free incrementing id for ephemeral list keys. */
let counter = 0;
export function generateId(): string {
  counter += 1;
  return `id-${counter}-${Date.now().toString(36)}`;
}
