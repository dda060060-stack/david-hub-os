export const PROJECT_CONTACT = {
  // Format international sans "+" ni espaces (utilisé uniquement derrière les liens wa.me)
  whatsappNumber: '22665359481',
  // Optionnel : affiché sur desktop uniquement si le fichier existe dans public/assets/brand/
  whatsappQrPath: '/assets/brand/whatsapp-qr.png',
  // Formulaire officiel Hub TechGenie — Projets & Collaborations
  googleFormUrl:
    'https://docs.google.com/forms/d/e/1FAIpQLSfDHmh5ZEdo9g6mzgcexY8At0jkHPBxG_aFqdaAqLim1omshg/viewform',
};

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${PROJECT_CONTACT.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
