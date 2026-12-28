export function Input({ label, id, className = '', ...props }) {
  return <label htmlFor={id} className="block text-sm font-medium text-ink">{label}<input id={id} className={`mt-2 block w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink outline-none transition focus:border-olive focus:ring-2 focus:ring-olive/15 ${className}`} {...props} /></label>;
}
