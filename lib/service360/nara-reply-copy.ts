export const NARA_REPLY_COPY = {
  es: {
    title: "Sugerencia de Nara", query: "Palabras clave", search: "Buscar sugerencia",
    source: (title: string) => `Artículo de tu organización · ${title}`, insert: "Insertar en la respuesta",
    empty: "Nara no encontró un fragmento claro en los artículos publicados.",
  },
  en: {
    title: "Nara suggestion", query: "Keywords", search: "Find suggestion",
    source: (title: string) => `Article from your organization · ${title}`, insert: "Insert into reply",
    empty: "Nara found no clear excerpt in the published articles.",
  },
  pt: {
    title: "Sugestão da Nara", query: "Palavras-chave", search: "Buscar sugestão",
    source: (title: string) => `Artigo da sua organização · ${title}`, insert: "Inserir na resposta",
    empty: "A Nara não encontrou um trecho claro nos artigos publicados.",
  },
  fr: {
    title: "Suggestion de Nara", query: "Mots-clés", search: "Chercher une suggestion",
    source: (title: string) => `Article de votre organisation · ${title}`, insert: "Insérer dans la réponse",
    empty: "Nara n’a trouvé aucun extrait clair dans les articles publiés.",
  },
} as const;
