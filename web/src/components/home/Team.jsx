import { image } from './images.js';

const GROUPS = [
  ['Supervisors', ['Anara Sandygulova', 'Medet Mukushev']],
  ['Students', ['Nurtore Amangeldi', 'Aslanbay Myrkalykov', 'Yerslan Shakenov', 'Ayan Zhapsar']],
];

export default function Team() {
  return (
    <section className="home-team">
      <div className="home-inner home-section">
        <h2>Meet our team</h2>
        <div className="home-team-groups">
          {GROUPS.map(([group, people]) => (
            <div key={group}>
              <h3>{group}</h3>
              <ul>
                {people.map((name) => (
                  <li key={name}>
                    <div className="home-team-photo">
                      <img
                        loading="lazy"
                        src={image(`team-${name.toLowerCase().replace(' ', '-')}`)}
                        width="360"
                        height="450"
                        alt={name}
                      />
                    </div>
                    {/* The photo already gives the name to a screen reader. */}
                    <span aria-hidden="true">{name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
