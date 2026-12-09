// The static publication keeps the service URL separate so browser drafts survive tunnel changes.
export async function recognitionEndpoint() {
  if (location.origin !== 'https://dehydrohaloalkan.github.io') return '/api/recognize';
  const response = await fetch(new URL('./recognition-endpoint.json', import.meta.url), {cache:'no-store'});
  if (!response.ok) throw new Error('Адрес распознавания временно недоступен. Попробуйте позже.');
  const {url} = await response.json();
  const endpoint = new URL(url);
  const tunnelHost = /^[a-z0-9-]+(?:\.app)?\.lhr\.life$/.test(endpoint.hostname);
  if (!tunnelHost || endpoint.protocol !== 'https:' || endpoint.pathname !== '/api/recognize' ||
      endpoint.username || endpoint.password || endpoint.port || endpoint.search || endpoint.hash) {
    throw new Error('Адрес распознавания настроен неверно.');
  }
  return endpoint.href;
}
