/**
 * Recursos visuales provisionales del catálogo público.
 * Las fotografías vienen de Unsplash y se usan como referencia mientras el
 * cliente entrega el banco fotográfico definitivo. Los iconos sí pertenecen
 * al paquete local aprobado en img/icon.
 */
export const SERVICE_MEDIA = Object.freeze({
  banos: {
    icon: "img/icon/bathroom.png",
    image: "https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&fm=webp&w=960&q=82",
    alt: "Perro de pelaje claro listo para su rutina de baño"
  },
  colegio: {
    icon: "img/icon/School.png",
    image: "https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&fm=webp&w=960&q=82",
    alt: "Perro atento disfrutando una actividad al aire libre"
  },
  hotel: {
    icon: "img/icon/hotel.png",
    image: "https://images.unsplash.com/photo-1551717743-49959800b1f6?auto=format&fit=crop&fm=webp&w=960&q=82",
    alt: "Perro descansando tranquilo en una zona verde"
  },
  peluqueria: {
    icon: "img/icon/hairdressers%20shop.png",
    image: "https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&fm=webp&w=960&q=82",
    alt: "Perro pequeño con el pelaje cuidado después de peluquería"
  }
});

export const serviceMedia = (categoryId) => SERVICE_MEDIA[categoryId] ?? {
  icon: "img/icon/accessories.png",
  image: "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&fm=webp&w=960&q=82",
  alt: "Perro feliz atendido por Animal Friends"
};
