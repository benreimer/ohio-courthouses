// Where the older script in main.js meets the parts of the screen that React draws. It goes away once every part has moved.
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {List, type ListProps} from './List.tsx';

const list = createRoot(document.getElementById('list')!);
export const showList = (props: ListProps) => flushSync(() => list.render(<List {...props}/>));   // drawn at once, so the rest of the page can rely on it
