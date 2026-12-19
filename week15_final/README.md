# Daily Film

One film a day, picked from TMDB by the date, with a line on why it was picked.

[![Live](https://img.shields.io/badge/Live-dailyfilm.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=00ff41)](https://dailyfilm.vercel.app/)

<img src="docs/main_interface.png" alt="Home page: today's film" width="100%" />

<img src="docs/movie_detail.png" alt="Film page" width="100%" />

<img src="docs/share_poster.png" alt="Share poster" width="100%" />

Step through earlier days with the arrow keys, a click on either half of the picture, a swipe on a phone, or a two-finger swipe on a trackpad. The calendar in the top right jumps to any day since January 1, 2025.

## How a day's film is chosen

Each weekday has a theme, set in [`src/config/curation.js`](src/config/curation.js):

| Day | Theme |
|---|---|
| Sunday | Sunday Discovery |
| Monday | Critics' Choice Monday |
| Tuesday | Sci-Fi Tuesday |
| Wednesday | Mid-Week Adrenaline |
| Thursday | Throwback Thursday |
| Friday | Pop Culture Friday |
| Saturday | Spectacle Saturday |

New Year's Day, Valentine's Day, Halloween, Christmas Eve and Christmas use their own lists instead.

[`src/services/recommendationEngine.ts`](src/services/recommendationEngine.ts) walks each theme's TMDB list in a fixed shuffled order, one step a week for a weekday theme and one a day for a holiday, so the date alone decides the film. A film that fits several themes is shown only under one of them, and weekdays within 30 days of a holiday skip that holiday's film. The browser keeps each day's pick, so a day you have seen shows the same film later even if TMDB's lists have moved.

A simulated year against the live API (385 days) gave 378 different films, with no film shown twice within 90 days. The closest repeat was 147 days apart.

Under the title, the theme says why the day has this kind of film, and a second line gives the film's own case: its TMDB rating and vote count, director and year.

## December 2026 cleanup

The course version from Fall 2025 had twelve pages: discovery lists, person and company pages, a watch list, a feedback form and the final presentation. In December 2026 the site was cut down to the daily pick.

| | Fall 2025 | Now |
|---|---|---|
| Pages | 12 | 3 (home, film, about) |
| JavaScript | 892 KB, 279 KB gzipped | 512 KB, 165 KB gzipped |
| Deploy size (`dist`) | about 154 MB | 1.8 MB |
| Lines in `src` | 7,109 | 4,563 |

The same round fixed films repeating within weeks (Mondays had shown the same film in 12 of 17 weeks), moved all text to Inter and JetBrains Mono with nothing under 12 px, and made switching days take about 0.3 s instead of 0.9 s. Old addresses such as `/popular` or `/person/...` redirect to the home page.

The course version is kept under the git tag `course-final-2025`:

```bash
git worktree add ../dailyfilm-course course-final-2025
```

## Running it locally

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. Without a TMDB key, the dev server sends `/api` requests to the live site. To use your own key, put `TMDB_API_KEY=...` in `.env`.

Checks: `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`.

## Stack

React 19, Vite, TypeScript, Tailwind CSS 4, Framer Motion and TanStack Query, deployed on Vercel. Browser requests to TMDB go through [`api/tmdb.js`](api/tmdb.js), a Vercel function that keeps the API key on the server. Vercel's CDN caches each response for an hour.

```text
api/tmdb.js            TMDB proxy, keeps the key on the server
src/config/            weekday themes and holiday lists
src/services/          pick engine and TMDB client
src/hooks/             daily pick and film queries, prefetch
src/pages/             Home, MovieDetail, About, NotFound
src/components/        home, movie, about and share-poster parts
src/utils/             dates, chart scale, review text, reason line
```

---

This product uses the TMDB API but is not endorsed or certified by TMDB.

Gavin Zhang, NYU Dynamic Web, Fall 2025
