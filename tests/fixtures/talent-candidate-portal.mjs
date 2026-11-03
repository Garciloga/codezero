export const org = "00000000-0000-4000-8000-000000000001";
export function portalFixture() {
  return {
    profile: {
      candidate_id: "00000000-0000-4000-8000-000000000121",
      full_name: "Ana Ejemplo",
      headline: "Desarrolladora de software",
      skills: ["SQL"],
      experience: [],
    },
    vacancies: [
      {
        vacancy_id: "00000000-0000-4000-8000-000000000111",
        title: "Backend Developer",
        description:
          "Construye servicios fiables. Vacante de prueba QA, sin oferta real.",
        location: "Ciudad de México",
        modality: "remote",
        required_skills: ["SQL", "Python"],
      },
    ],
    applications: [],
    interviews: [],
    documents: [],
    tasks: [],
    submissions: [],
    messages: [],
    preferences: [],
    consents: [],
    privacyRequests: [],
  };
}
