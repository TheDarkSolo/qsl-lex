import { image } from './images.js';

const PORTRAITS = [
  {
    photo: 'portrait-older',
    alt: 'An older man with a hearing aid, looking up',
    number: '1.5+ billion',
    text: 'people have hearing problems worldwide',
    source: 'World Health Organization',
    href: 'https://www.who.int/health-topics/hearing-loss',
  },
  {
    photo: 'portrait-younger',
    alt: 'A young man in profile with his eyes closed, sunlight on his face',
    number: '200,000+',
    text: 'deaf people live in Kazakhstan',
    source: 'Association of the Deaf “Zhasnur”, in The Astana Times',
    href: 'https://astanatimes.com/2016/09/expert-says-the-deaf-still-face-challenges-in-kazakhstan/',
  },
];

/** Two figures, each beside a face that looks towards it. */
export default function Portraits() {
  return (
    <section className="home-portraits" aria-label="People with hearing loss">
      {PORTRAITS.map(({ photo, alt, number, text, source, href }) => (
        <figure key={photo}>
          <img
            loading="lazy"
            sizes="(min-width: 760px) 64vw, 100vw"
            srcSet={`${image(`${photo}-900`)} 900w, ${image(photo)} 1500w`}
            src={image(photo)}
            width="1500"
            height="1000"
            alt={alt}
          />
          <figcaption>
            <p>
              <strong>{number}</strong> {text}
            </p>
            <p className="home-source">
              Source: <a href={href}>{source}</a>
            </p>
          </figcaption>
        </figure>
      ))}
    </section>
  );
}
