/* A section fades up once, the first time it is on screen. With reduced motion it is simply there. */
export const reveal = (still, i = 0) => (still ? {} : { initial: { opacity: 0, y: 10 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: .1 }, transition: { duration: .35, delay: Math.min(i, 8) * .05 } });
