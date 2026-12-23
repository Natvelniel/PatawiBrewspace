export const STORE_ADDRESS =
  process.env.NEXT_PUBLIC_STORE_ADDRESS?.trim() ||
  'Perum Puri Intan No 91 Pabuaran, Purwokerto Utara, Kab. Banyumas, Jawa Tengah 53171';

export const STORE_WHATSAPP_DISPLAY =
  process.env.NEXT_PUBLIC_STORE_WA?.trim() || '+62 813 2755 9999';

export const STORE_WHATSAPP_DIGITS = STORE_WHATSAPP_DISPLAY.replace(/\D/g, '').replace(
  /^0/,
  '62',
);

export const STORE_WHATSAPP_URL = `https://wa.me/${STORE_WHATSAPP_DIGITS}`;
