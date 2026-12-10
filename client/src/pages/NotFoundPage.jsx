import { Link } from 'react-router-dom';
import { companionUrl, pose } from '../brand/index.js';

export function NotFoundPage() {
  return <div className="mx-auto max-w-3xl px-4 py-16">{companionUrl && <img src={pose('think')} alt="" className="mb-6 h-48" />}<h1 className="text-4xl wide">This road ends here</h1><p className="mb-6 mt-3 text-lg">There is no page at this address. Check the link, or start again from home.</p><Link className="btn-primary" to="/">Go to home</Link></div>;
}
