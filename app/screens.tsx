// Where the older script in main.js meets the parts of the screen that React draws. It goes away once every part has moved.
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {List, type ListProps} from './List.tsx';
import {Data, type DataProps} from './Data.tsx';

const root = (id: string) => createRoot(document.getElementById(id)!), list = root('list'), data = root('data');
// Drawn at once, so the rest of the page can rely on it.
export const showList = (props: ListProps) => flushSync(() => list.render(<List {...props}/>));
export const showData = (props: DataProps) => flushSync(() => data.render(<Data {...props}/>));
