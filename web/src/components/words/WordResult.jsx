import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { formatNumber, formatPercent } from '../../lib/format.js';
import { useHandshapePath } from '../../lib/links.js';
import { groupByMainShape } from './words.js';
import ShapeLink from './ShapeLink.jsx';
import WordLink from './WordLink.jsx';

const countLanguages = (n) => `${n} ${n === 1 ? 'language' : 'languages'}`;

/** The main finding in one sentence. */
function headline(groups, total, shapeId) {
  const size = groups[0].members.length;
  const leaders = groups.filter((group) => group.members.length === size);
  if (total === 1) return `Only one language has this word. Its main handshape is ${shapeId(groups[0])}.`;
  if (groups.length === 1) return `All ${total} languages use ${shapeId(groups[0])} most.`;
  if (size === 1) return `Each of the ${total} languages has a different main handshape.`;
  if (leaders.length === 1) return `${size} of ${total} languages use ${shapeId(groups[0])} most.`;
  const names = leaders.map(shapeId);
  return `No single handshape leads: ${names.slice(0, -1).join(', ')} and ${names.at(-1)} are each the main one in ${size} of ${total} languages.`;
}

function LanguageCard({ word, member, name, handshapes, withMain }) {
  const main = member.shapes[0];
  const others = member.shapes.slice(1);
  return (
    <li className="words-card">
      <Link
        className="words-language"
        to={`/network?lang=${encodeURIComponent(member.languageId)}&word=${encodeURIComponent(word)}`}
      >
        {name}
      </Link>
      <div className="words-strength">
        <span className="words-meter" aria-hidden="true">
          <span style={{ width: `${main.share}%` }} />
        </span>
        <span>
          {formatPercent(main.share)} {handshapes[main.index].id}
          <span className="words-hands">
            {' '}
            of {formatNumber(member.frames)} {member.frames === 1 ? 'hand' : 'hands'}
          </span>
        </span>
      </div>
      {member.tied && (
        <p className="words-tie">
          Tied with{' '}
          {others
            .filter((use) => use.frames === main.frames)
            .map((use) => handshapes[use.index].id)
            .join(', ')}
        </p>
      )}
      {(withMain || others.length > 0) && (
        <ul className="words-shapes" aria-label={withMain ? 'Handshapes' : 'Other handshapes'}>
          {(withMain ? member.shapes : others).map((use) => (
            <li key={use.index}>
              <ShapeLink shape={handshapes[use.index]} use={use} frames={member.frames} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Group({ group, total, word, handshapes, names }) {
  const shape = handshapes[group.shape];
  const handshapePath = useHandshapePath();
  const { median, min, max } = group.strength;
  const size = group.members.length;
  return (
    <section className="words-group" aria-label={`Main handshape ${shape.id}`}>
      <header className="words-group-head">
        <Link className="words-group-shape" to={handshapePath(shape.id)}>
          <HandGlyph skeleton={shape.skeleton} size={112} />
          <h3>{shape.id}</h3>
        </Link>
        <p>
          <strong>
            {size} of {total}
          </strong>{' '}
          languages
        </p>
        <p className="words-range">
          {shape.id} is {formatPercent(min)}
          {max > min && ` to ${formatPercent(max)}`} of the hands in these languages
          {max > min && `, median ${formatPercent(median)}`}.
        </p>
      </header>
      <ul className="words-cards">
        {group.members.map((member) => (
          <LanguageCard
            key={member.languageId}
            word={word}
            member={member}
            name={names.get(member.languageId)}
            handshapes={handshapes}
          />
        ))}
      </ul>
    </section>
  );
}

function ResultTable({ groups, word, handshapes, names }) {
  return (
    <div className="scroll-x" tabIndex={0} role="region" aria-label="Table of languages">
      <table>
        <caption className="visually-hidden">Handshapes of {word} by language</caption>
        <thead>
          <tr>
            <th scope="col">Language</th>
            <th scope="col">Main handshape</th>
            <th scope="col" className="number">
              Share
            </th>
            <th scope="col">Other handshapes</th>
            <th scope="col" className="number">
              Labelled hands
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.flatMap((group) =>
            group.members.map((member) => (
              <tr key={member.languageId}>
                <th scope="row">{names.get(member.languageId)}</th>
                <td>{handshapes[group.shape].id}</td>
                <td className="number">{formatPercent(member.shapes[0].share)}</td>
                <td>
                  {member.shapes
                    .slice(1)
                    .map((use) => `${handshapes[use.index].id} ${formatPercent(use.share)}`)
                    .join(', ') || 'none'}
                </td>
                <td className="number">{formatNumber(member.frames)}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function WordResult({ word, entry, otherSpellings, index, headingRef, onResult }) {
  const [showTable, setShowTable] = useState(false);
  const names = useMemo(
    () => new Map(index.languages.map((language) => [language.id, language.name])),
    [index],
  );
  const groups = useMemo(() => groupByMainShape(entry), [entry]);
  const members = groups.flatMap((group) => group.members);
  const total = members.length;
  const ties = members.filter((member) => member.tied).length;
  const shared = groups.filter((group) => group.members.length > 1);
  const single = groups.filter((group) => group.members.length === 1);
  const { handshapes } = index;
  const common = { word, handshapes, names };
  const finding = headline(groups, total, (group) => handshapes[group.shape].id);
  useEffect(() => onResult(`${word}. ${finding}`), [onResult, word, finding]);

  return (
    <article className="words-result">
      <header className="words-result-head">
        <h2 ref={headingRef} tabIndex={-1}>{word}</h2>
        <p className="words-headline">{finding}</p>
        <p>
          The same handshape does not mean the same sign: movement and place, which this data does not have,
          can differ.
        </p>
        {otherSpellings.length > 0 && (
          <p>
            Also in the data:{' '}
            {otherSpellings.map((item) => (
              <span key={item.word}>
                <WordLink word={item.word} /> ({countLanguages(item.languages)}){' '}
              </span>
            ))}
          </p>
        )}
        <button
          type="button"
          className="button words-toggle"
          aria-pressed={showTable}
          onClick={() => setShowTable(!showTable)}
        >
          Show table
        </button>
      </header>
      {showTable ? (
        <ResultTable groups={groups} {...common} />
      ) : (
        <>
          {shared.map((group) => (
            <Group key={group.shape} group={group} total={total} {...common} />
          ))}
          {single.length > 0 && (
            <section className="words-single">
              <h3>{shared.length > 0 ? 'Main handshape in one language only' : 'By language'}</h3>
              <ul className="words-cards">
                {single.map(({ members: [member] }) => (
                  <LanguageCard
                    key={member.languageId}
                    member={member}
                    name={names.get(member.languageId)}
                    withMain
                    word={word}
                    handshapes={handshapes}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <p className="words-hint">
        The main handshape is the one with the most labelled hands for the word. Up to five
        handshapes are kept for each language, so the shares can add up to less than 100%.
        {ties > 0 &&
          ` In ${countLanguages(ties)} two or more handshapes tie for first place; they are grouped by the one the data lists first.`}
      </p>
    </article>
  );
}
