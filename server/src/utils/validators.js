export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const MAX_MONEY = 99_999_999.99;
const writableBookFields = new Set([
  'title', 'author', 'isbn', 'category', 'description', 'price', 'mrp',
  'stock', 'cover_url', 'cover_urls', 'language', 'binding', 'weight_grams', 'is_active',
]);

function validOptionalText(value, field, maxLength = 5000) {
  if (value === null || (typeof value === 'string' && value.length <= maxLength)) return null;
  return `${field} must be text${maxLength ? ` no longer than ${maxLength} characters` : ''}, or null.`;
}

function validateBookFields(input, { creating }) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Request body must be a JSON object.' };
  const data = {};
  const fields = Object.keys(input).filter((field) => writableBookFields.has(field));
  if (!creating && fields.length === 0) return { error: 'Provide at least one supported book field to update.' };

  if (creating) {
    for (const required of ['title', 'author']) {
      if (typeof input[required] !== 'string' || !input[required].trim()) return { error: `${required} is required.` };
    }
    if (typeof input.mrp !== 'number' || !Number.isFinite(input.mrp) || input.mrp <= 0 || input.mrp > MAX_MONEY) {
      return { error: 'mrp is required and must be greater than 0.' };
    }
    const images = Array.isArray(input.cover_urls) ? input.cover_urls : (input.cover_url ? [input.cover_url] : []);
    if (images.length < 1 || images.length > 5 || images.some((url) => typeof url !== 'string' || !url.trim() || url.length > 2048)) {
      return { error: 'Upload at least 1 and at most 5 book images before publishing.' };
    }
    if (!Object.hasOwn(input, 'price') || input.price === null || input.price === '') data.price = input.mrp;
    if (!Object.hasOwn(input, 'stock') || input.stock === null || input.stock === '') data.stock = 1;
  }

  for (const field of ['title', 'author', 'category']) {
    if (!Object.hasOwn(input, field)) continue;
    const max = field === 'category' ? 120 : 300;
    if (field === 'category' && (input[field] === null || input[field] === '')) { data[field] = null; continue; }
    if (typeof input[field] !== 'string' || (field !== 'category' && !input[field].trim()) || input[field].trim().length > max) {
      return { error: `${field} must be a non-empty string of at most ${max} characters.` };
    }
    data[field] = input[field].trim();
  }

  for (const field of ['isbn', 'description', 'cover_url', 'language']) {
    if (!Object.hasOwn(input, field)) continue;
    const max = field === 'description' ? 10000 : field === 'cover_url' ? 2048 : 300;
    const error = validOptionalText(input[field], field, max);
    if (error) return { error };
    data[field] = typeof input[field] === 'string' ? input[field].trim() : null;
  }

  if (Object.hasOwn(input, 'cover_urls')) {
    if (!Array.isArray(input.cover_urls) || input.cover_urls.length > 5
      || input.cover_urls.some((url) => typeof url !== 'string' || url.length > 2048)) {
      return { error: 'cover_urls must contain at most 5 valid image URLs.' };
    }
    data.cover_urls = input.cover_urls.map((url) => url.trim()).filter(Boolean);
    if (data.cover_urls.length && !Object.hasOwn(input, 'cover_url')) data.cover_url = data.cover_urls[0];
  }
  if (creating && !Object.hasOwn(data, 'cover_urls')) {
    data.cover_urls = [input.cover_url];
  }

  for (const field of ['price', 'mrp']) {
    if (!Object.hasOwn(input, field)) continue;
    const value = input[field];
    if (field === 'price' && creating && (value === '' || value === null)) continue;
    if (field === 'mrp' && value === null) { data[field] = null; continue; }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
      return { error: `${field} must be a number between 0 and ${MAX_MONEY}.` };
    }
    data[field] = value;
  }

  if (creating && !Object.hasOwn(data, 'mrp')) data.mrp = input.mrp;
  if (creating && !Object.hasOwn(data, 'category')) data.category = null;
  if (creating && !Object.hasOwn(data, 'price')) data.price = data.mrp;
  if (creating && !Object.hasOwn(data, 'stock')) data.stock = 1;

  for (const field of ['stock', 'weight_grams']) {
    if (!Object.hasOwn(input, field)) continue;
    const value = input[field];
    if (field === 'weight_grams' && value === null) { data[field] = null; continue; }
    if (!Number.isInteger(value) || value < 0) return { error: `${field} must be a whole number greater than or equal to 0.` };
    data[field] = value;
  }

  if (Object.hasOwn(input, 'binding')) {
    if (input.binding !== null && !['paperback', 'hardcover'].includes(input.binding)) {
      return { error: 'binding must be paperback or hardcover.' };
    }
    data.binding = input.binding;
  }
  if (Object.hasOwn(input, 'is_active')) {
    if (typeof input.is_active !== 'boolean') return { error: 'is_active must be a boolean.' };
    data.is_active = input.is_active;
  }

  return { data };
}

export function validateCreateBook(input) {
  return validateBookFields(input, { creating: true });
}

export function validateUpdateBook(input) {
  return validateBookFields(input, { creating: false });
}
