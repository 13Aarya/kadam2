import { Link } from 'react-router-dom';

const ROWS = [
  ['Failed sign-up gave no reason', 'On 10 December 2026, email sign-up on strava.com answered only “Please try again later”. A later attempt with another account worked.', 'Every failure names its cause, counts down any wait, offers an email code and shows a reference for support.', '/signup', 'Open sign-up'],
  ['Past activities are hard to question', 'Extra filters appear only after choosing a sport, and the help guide mentions no saved searches.', 'All filters are visible from the start, with totals, saved views, shareable addresses and comparison of up to four activities.', '/activities', 'Open activities'],
  ['Feed order sits deep in settings', 'It is four levels down and applies only to activities that arrive later.', 'Order and hidden sports change inside the feed, at once, and are remembered.', '/feed', 'Open the feed'],
  ['Navigation changes from page to page', 'Four public pages showed four different headers, and one page showed only a spinner for 18 seconds.', 'One navigation on every page, with the same five places on a computer and a phone. Slow pages explain themselves after 8 seconds and offer a retry.', '/', 'Open home'],
  ['Advice, company and food live in other apps', 'No chat inside the website was found that covers them together.', 'The companion covers rest, meals, people nearby and reminders. It asks for consent first and sends warning signs to medical help.', '/companion/settings', 'Open the companion'],
];

export function DesignNotesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:py-16">
      <h1 className="max-w-[18ch] text-4xl leading-none wide md:text-6xl">What we found, and what we changed</h1>
      <p className="mt-5 max-w-[62ch] text-lg">Kadam began as a study of the Strava website. Five problems stood out, and each one became a feature here. Kadam is an independent student project and is not connected to Strava.</p>
      <ol className="mt-12 space-y-10">
        {ROWS.map(([title, found, change, to, label], i) => (
          <li key={title} className="grid gap-4 md:grid-cols-[6rem_1fr_1fr] md:gap-8">
            <div className="stone h-24 w-20"><div className="stone-head h-9" /><p className="pt-1 text-center text-4xl wide tnum">{i + 1}</p></div>
            <div><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 leading-relaxed text-granite">{found}</p></div>
            <div><h3 className="text-xl font-bold">In Kadam</h3><p className="mb-2 mt-2 leading-relaxed">{change}</p><Link className="link" to={to}>{label}</Link></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
