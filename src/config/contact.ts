export const PROJECT_CONTACT = {
  // Format international sans "+" ni espaces (utilisé uniquement derrière les liens wa.me)
  whatsappNumber: '22665359481',
  // Optionnel : affiché sur desktop uniquement si le fichier existe dans public/assets/brand/
  whatsappQrPath: '/assets/brand/whatsapp-qr.png',
  // À renseigner dès que le formulaire Google Forms est créé (vide = aucun bouton mort)
  googleFormUrl: '',
};

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${PROJECT_CONTACT.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
