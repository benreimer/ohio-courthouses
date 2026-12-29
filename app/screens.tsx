// Where the older script in main.js meets the parts of the screen that React draws. It goes away once every part has moved.
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {List, type ListProps} from './List.tsx';
import {Menu, openMenu, type MenuProps} from './Menu.tsx';
import {Safe} from './Safe.tsx';

const root = (id: string) => createRoot(document.getElementById(id)!), list = root('list'), menu = root('menu');
// Drawn at once, so the rest of the page can rely on it.
export const showList = (props: ListProps) => flushSync(() => list.render(<Safe part="The list"><List {...props}/></Safe>));
export const showMenu = (props: MenuProps) => flushSync(() => menu.render(<Menu {...props}/>));
export {openMenu};
