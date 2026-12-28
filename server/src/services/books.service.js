// The HTTP controller currently performs the small Supabase queries directly.
// Keep this module as the seam for catalog rules that grow beyond CRUD.
export async function listBooks(_filters = {}) {
  throw new Error('Use the book controller until catalog service rules are introduced.');
}
