import { useSearchParams } from 'react-router-dom';
import { Empty } from './Status.jsx';

/**
 * Prompt for a page without a selected language. `children` says what choosing one gives.
 * Known languages would be selected, so any id left in the address is one the data does not have.
 */
export default function ChooseLanguage({ children }) {
  const [params] = useSearchParams();
  const unknown = [...new Set((params.get('lang') ?? '').split(',').filter(Boolean))];
  return (
    <Empty>
      {unknown.length > 0 &&
        `The address asks for ${unknown.map((id) => `“${id}”`).join(', ')}, which ${
          unknown.length === 1 ? 'is not a language set' : 'are not language sets'
        } in this data. `}
      {children}
    </Empty>
  );
}
