import { jsonLdString } from '../structured-data';

export function JsonLd({ data }: { data: Record<string, unknown> | null }) {
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      // Serialised with `<` escaped by `jsonLdString`.
      dangerouslySetInnerHTML={{ __html: jsonLdString(data) }}
    />
  );
}
