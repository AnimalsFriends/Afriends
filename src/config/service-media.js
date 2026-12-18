const SERVICE_MEDIA = Object.freeze({
  banos: {
    icon: "img/icon/bathroom.png",
    image: "assets/img/services/banos.avif",
    alt: "Perro durante su rutina de baño"
  },
  colegio: {
    icon: "img/icon/School.png",
    image: "assets/img/services/colegio-canina.avif",
    alt: "Perros participando en actividades del colegio canino"
  },
  hotel: {
    icon: "img/icon/hotel.png",
    image: "assets/img/services/hotel-canino.avif",
    alt: "Perro descansando en el hotel canino"
  },
  peluqueria: {
    icon: "img/icon/hairdressers%20shop.png",
    image: "https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&fm=webp&w=960&q=82",
    alt: "Perro con el pelaje cuidado después de peluquería"
  },
  adiestramiento: {
    icon: "img/icon/accessories.png",
    image: "assets/img/services/adiestramiento-canino.avif",
    alt: "Perro en una sesión de adiestramiento"
  },
  "adiestramiento-canino": {
    icon: "img/icon/accessories.png",
    image: "assets/img/services/adiestramiento-canino.avif",
    alt: "Perro en una sesión de adiestramiento"
  },
  veterinaria: {
    icon: "img/icon/accessories.png",
    image: "assets/img/services/veterinaria-canina.avif",
    alt: "Perro durante una revisión veterinaria"
  },
  "atencion-veterinaria": {
    icon: "img/icon/accessories.png",
    image: "assets/img/services/veterinaria-canina.avif",
    alt: "Perro durante una revisión veterinaria"
  },
  accesorios: {
    icon: "img/icon/accessories.png",
    image: "assets/img/services/accesorios.avif",
    alt: "Accesorios para mascotas"
  }
});

export const serviceMedia = (categoryId) => SERVICE_MEDIA[categoryId] ?? {
  icon: "img/icon/accessories.png",
  image: "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&fm=webp&w=960&q=82",
  alt: "Perro feliz atendido por Animal Friends"
};
