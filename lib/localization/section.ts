export function messageSection(path:string){
 if(path.startsWith('/detroid/')){
  const section=path.split('/')[2];
  if(["academia","capitulos","conversaciones","experiencia","gestion","laboratorio","misiones","studio","temporadas"].includes(section))return 'prisma-'+section;
 }
 if(/^\/(detroid|p0)(?:\/|$)/.test(path))return 'prisma';if(/^\/analytics(?:\/|$)/.test(path))return 'analytics';if(/^\/(pasaporte|practicar|practice|simulator|diferenciadores)(?:\/|$)/.test(path))return 'focus';if(path.startsWith('/internal'))return 'internal';if(path.startsWith('/admin'))return 'admin';if(path.startsWith('/teams'))return 'teams';if(/^\/(inicio|dashboard|positions|learn|role-training|competencies|certificates|community|mentoring|employment-kit|workshops|courses|resources|growth|oportunidades)/.test(path))return 'learning';if(/^\/(help|profile|news|portfolio)/.test(path))return 'help';return 'public';}

