// Player-facing manual of everything this fork adds or changes compared to upstream Basketball GM.
// Written for players (what it is, where to find it, how it works, how to use it, which League Extras switch controls it),
// rewritten from docs/native-features.md, the other docs/ files and common/nativeFeatures.ts (the authority on switch names
// and defaults). Keep it in sync when features change. Loaded lazily by index.tsx, so its size doesn't weigh on the main
// bundle. Screenshots live in public/img/fork-manual/ (not precached by the service worker).

export type ManualImage = {
	src: string;
	alt: string;
	caption?: string;
	width: number;
	height: number;
};

export type ManualExample = {
	title: string;
	text: string[];
};

export type ManualEntry = {
	title: string;
	// Where to find it in the game
	where?: string;
	// The League Extras switch (or other setting) and its default. "Always on" means it is part of the core model.
	toggle?: string;
	// Short summary, always shown
	body: string[];
	// How it works in play terms: what drives it, the numbers you see, how it interacts with other features
	how?: string[];
	// How to use it, step by step
	steps?: string[];
	// Worked examples
	examples?: ManualExample[];
	tips?: string[];
	caveats?: string[];
	images?: ManualImage[];
};

export type ManualSection = {
	id: string;
	title: string;
	intro?: string;
	entries: ManualEntry[];
};

const CORE = "Always on (part of the fork's core model, no switch)";

// A League Extras switch with its defaults: new leagues / existing leagues (leagues made before the switch existed)
const sw = (
	name: string,
	newLeagues: string,
	existing: string,
	extra?: string,
) =>
	`${name} — new leagues: ${newLeagues} · existing leagues: ${existing}${extra ? ` (${extra})` : ""}`;

// A screenshot from public/img/fork-manual/ (all taken at 1042 px wide unless given)
const img = (
	file: string,
	height: number,
	alt: string,
	caption?: string,
	width = 1042,
): ManualImage => ({
	src: `/img/fork-manual/${file}.webp`,
	alt,
	caption,
	width,
	height,
});

export const MANUAL_SECTIONS: ManualSection[] = [
	{
		id: "start",
		title: "Start here",
		intro:
			'This fork of Basketball GM adds dozens of pages, a much deeper game simulation, a richer player model, coaching staffs, AI general managers, front office finances, deeper drafting and scouting, and a whole College mode. Most of it is basketball only; contracts, trades, the Draft Board and the scouting system also work in the other sports. Each entry below has a short summary; open "More" for how it works, step-by-step use, worked examples, tips and caveats.',
		entries: [
			{
				title: "Core features vs. League Extras",
				where: "Tools → League Settings → League Extras tab",
				body: [
					"Most of the fork's changes to how the game plays (the game sim model, the player model, coaching staff, AI GMs, front office, draft and scouting systems) are the core model: every league has them and they cannot be turned off. When you load an older league, it is converted once (new ratings derived, staffs and GMs created) and plays the fork's model from then on.",
					"Everything that is still optional is a switch on the League Extras tab of League Settings. A feature that is off disappears from menus, the command palette, More links and the dashboard, its pages say it is turned off, and its background work stops.",
				],
				how: [
					'"Existing leagues" in this manual means leagues created before a setting existed. Switches that change how games or the AI play default to off there, so the league keeps playing as it did; display-only features (pages, cards, news) default to on everywhere. New leagues get the defaults listed with each feature.',
					"The one-time conversion of an older league happens on load: expanded ratings and sub-ratings are derived from the current ratings, ovr and pot are recomputed with the sim-calibrated formula, every team gets a coaching staff and every AI team a general manager. Positions and archetype labels may change. The realistic schedule and marquee games start with the next regular season's schedule; realistic and career aging with the next preseason development.",
					"College leagues keep off what College mode turns off (trades, contracts, finances and the features built on them), even though those features are core in pro leagues.",
				],
				steps: [
					"Open Tools → League Settings and pick the League Extras tab.",
					"Expand a category (History & Stories, Game Simulation, Players, Contracts, Trades, Draft & Scouting, Coaching, Front Office...) or type in Filter settings at the bottom.",
					"Flip switches and change options, then press Save settings. Only the League Extras tab is saved; the League Settings tab saves its own settings separately.",
					"Starting a new league? The New League screen has the same switches in its League extras categories at the bottom, so you can set them before the league is created.",
				],
				tips: [
					"Turning off a heavy display feature (Newspaper, Wrapped, Storylines, Season Odds) also stops its background work, which can make simming a very long league a little faster.",
				],
				caveats: [
					"The conversion of an old league is one-way: core features can't be turned back off, so keep a backup export if you want the stock behavior.",
				],
				images: [
					img(
						"league-extras",
						620,
						"League Extras tab of League Settings with the General options and collapsible categories",
						"League Extras: general options at the top, then one collapsible category per area. Every switch has its description under it.",
					),
				],
			},
			{
				title: "Other sports",
				body: [
					'In Football, Hockey and Baseball GM, basketball-only menu items and links are hidden and their pages show a short "only available for basketball" message.',
				],
				how: [
					"Works in every sport: contracts (options, guarantees, extensions, trade requests, holdouts, cap exceptions), trade features (explanations, AI offers, Trade Market, 3-team trades, pick protections, rumors), the Draft Board, the scouting system, CSV/PDF downloads, the side menu extras, award key stats and Award History, Extra Frivolities and the Power Rankings improvements.",
					"Basketball only: the game sim model, ratings, traits, archetypes and badges, the Newsroom pages, coaching staff, AI GMs, front office, college stats and College mode.",
				],
			},
		],
	},
	{
		id: "navigation",
		title: "Pages & navigation",
		entries: [
			{
				title: "Tabbed pages",
				body: [
					"Pages that belong with an original BBGM page are now tabs at the top of that page (the tab bar scrolls sideways on a phone). Each tab keeps its own URL, so old bookmarks and the command palette (Ctrl+K) still land on the right tab. Tabs of a turned-off feature are hidden.",
				],
				how: [
					"League Settings: League Settings, League Extras. Trading Block: Trading Block, Trade Market. Trade: 2 teams, 3 teams. Transactions: Transactions, Rumors, Trade Grader. League Finances: Finances, Contract Value, Economics, Home Court. Draft History: Draft History, Redraft, Pick Value.",
					"Draft Scouting: Draft Scouting, Draft Board, Mock Draft, Combine, Big Boards, Scouts, Pro Scouting, Staff Report, College/Overseas. Coaching Staff: Coaching Staff, Offense.",
					"Relatives: Relatives, Family Trees. Jersey Numbers: League, By Team. Player Ratings: Player Ratings, Archetypes, Skill Badges. League History: League History, Timeline, Coaches, Front Offices, Records Book, Eras. Player Stats: Player Stats, Milestones.",
					"Daily Schedule: Daily Schedule, Games to Watch, Best Games. Head-to-Head: Head-to-Head, Rivalries. Playoffs: Playoffs, Series Recaps, Bracket Archive, Bracket Challenge. Award Races: Award Races, Award History, Award Vote. Hall of Fame: Hall of Fame, Watch, Ballot.",
				],
				tips: [
					"If you can't find a page in the menu, look for it as a tab of its parent page, or type its name in the side menu's Filter menu box.",
				],
			},
			{
				title: "Reorganized side menu",
				body: [
					"The side menu is split into groups: League, Newsroom (News Feed, Rumors, Newspaper, Wrapped, Storylines), History, Team, Players, Draft / College, Stats, Tools, Settings, Commissioner (God Mode and editors, collapsed until expanded), Danger (Delete Old Data, Danger Zone, Delete All Leagues) and Help. Collapsed groups are remembered in your browser.",
				],
				how: [
					"Filter menu: a box at the top of the side menu that finds any page, including tab pages and command palette entries. Arrow keys move through the results, Enter opens one, Esc clears.",
					"Now: a group with the pages that matter in the current phase (playoffs, draft lottery and draft, re-signing, free agency, and in college leagues conference tournaments, departures, transfer portal and recruiting).",
					"Favorites: hover over any menu item and click its star to pin it to Favorites (for every league in this browser).",
					"Recently visited: the last 5 menu pages you opened in this league, with the exact season or team you picked.",
					"Badges: News Feed, Trade Offers and Newspaper show a small count of what's new since you last opened them.",
				],
				examples: [
					{
						title: "During the draft",
						text: [
							"The Now group shows Draft and Draft Scouting at the top of the menu; Recently visited lists the Draft, Wrapped and Newspaper pages you just opened, so you can jump back to the exact season you were reading.",
						],
					},
				],
				images: [
					img(
						"sidebar",
						948,
						"Side menu with the Now, Recently visited, League and Newsroom groups",
						"The side menu during the draft: Filter menu, Now, Recently visited, then the League and Newsroom groups.",
						152,
					),
				],
			},
			{
				title: "Calendar and play menu",
				where: "Play menu; God Mode schedule editor",
				body: [
					'The Play menu can play until a given day, a holiday, or your next road game, and converts "a week" or "a month" into game days correctly with the realistic schedule.',
				],
				how: [
					"With the realistic schedule (about 2 calendar days per game), Until day... asks for a schedule day and plays every day with games before it; Until Christmas / Until MLK Day stops before the next holiday slate; Until All-Star events and Until trade deadline stop on their own days.",
					"League Settings have a Schedule Days per Game (default 2, from 1.85 to 3) and an All-Star Break Length (0 = picked from the season length). The schedule editor has a Validate schedule panel (back-to-backs, 3-in-4s, home/away balance and longest road trip per team) and refuses to save broken schedules (a team playing twice on one day, a game with an inactive team).",
				],
				caveats: [
					"Changes to the season length settings take effect with the next schedule, i.e. the next regular season.",
				],
			},
		],
	},
	{
		id: "newsroom",
		title: "Newsroom & history pages",
		intro:
			"Pages written from your league's own records: results, box scores, awards and transactions. All basketball unless noted; each has its own League Extras switch.",
		entries: [
			{
				title: "Newspaper",
				where: "Newsroom → Newspaper; team pages (team edition); history pages",
				toggle: sw("Newspaper", "on", "on"),
				body: [
					'A front page plus sections written from the season: Playoffs, Awards, Teams, Players, Features, Transactions, Draft, By the numbers, Opinion and Colour & letters. During the season it is an early-season, midseason or playoff edition reporting "so far"; after the playoffs it becomes the final edition.',
				],
				how: [
					"The lead story follows the biggest thing in the league right now: the MVP race and the standings in the regular season, the series still alive in the playoffs, the champion after the Finals. The By the numbers box and league standings sidebar update with every game.",
					"An award race tracker shows the top 3 of the MVP, DPOY, ROY, Sixth Man, MIP and Clutch Player of the Year races with weekly movement (▲/▼ spots, new for a player who wasn't in the top 5). Named columnists (four per league, two per edition) argue the MVP debate, luck (record vs. point margin), the best defense or history. A medical desk lists who is out, day to day and back in the lineup, plus durability notes (Iron man, Durability watch).",
					"A team edition (Newspaper button on a team page) focuses on one franchise; Back issues cover earlier seasons; Print edition gives a print-friendly layout.",
					"Ratings quoted in stories are the ones your scouts see, with scouting fuzz. Under the No Visible Player Ratings challenge the paper describes players in words instead.",
				],
				examples: [
					{
						title: "Headlines from one simulated season",
						text: [
							'Early season (29 games in): "Luke Jackson (7.9 win shares) out front as the Apollos lead the league", with a top-5 win shares table and the standings so far.',
							'Final edition: "Turtles are champions; the numbers explain why": the No. 2 seed beat the Apollos 4-2 in the Finals, with the playoff record, point differential and the Finals MVP\'s line.',
						],
					},
				],
				tips: [
					"Read the Opinion section for the columnists' takes and the Features section for the All-Star weekend story and franchise history pieces.",
				],
				caveats: [
					"Pull quotes and letters marked Colour are invented voices; the numbers are real. Very old seasons whose box scores were deleted get fewer game stories.",
				],
				images: [
					img(
						"newspaper-final",
						620,
						"Newspaper front page of the final edition with the champion's story",
						"The final edition: lead story, By the numbers and the final standings.",
					),
				],
			},
			{
				title: "Wrapped",
				where:
					"Newsroom → Wrapped; Wrapped buttons on player, team and history pages",
				toggle: sw("Wrapped", "on", "on"),
				body: [
					"A tap-through story deck (phone-shaped cards) of a season, a team's year, a player's year, or the whole league's history, plus a Compare mode for two players, teams or seasons side by side.",
				],
				how: [
					'Slides cover the numbers that defined the year: leaders, records, the best games, awards and playoffs (when the season is over), and for a player his best nights and rankings. A season still in progress gets a "so far" deck without awards or playoffs.',
					"Compare shows a scoreboard of the main numbers (the better value in bold with ▸), the topics both sides have with a winner per topic, and the slides only one side has.",
				],
				steps: [
					"Open Wrapped from the menu (or the Wrapped button on a player or team page) and choose a season, team, player or All time.",
					"Move with the arrow keys, the on-card buttons, by tapping the left/right of the card or by swiping.",
					'The gear icon sets the number of slides, autoplay, quiz slides ("who led the league in...", with a score slide) and No spoilers.',
					"Save or copy any slide as a 1080×1920 PNG.",
				],
				caveats: [
					"The first visit to a big league builds a snapshot of the whole history, which can take a while; later visits are cached. Autoplay waits on an unanswered quiz question.",
				],
				images: [
					img(
						"wrapped",
						700,
						"First card of a season Wrapped deck: 1,230 games, 30 teams, 409 players",
						"The opening card of a season deck.",
						550,
					),
				],
			},
			{
				title: "Storylines",
				where:
					"Newsroom → Storylines; Storylines buttons on player and team pages",
				toggle: sw("Storylines", "on", "on"),
				body: [
					"Story cards found in your league's history: scoring explosions, big triple-doubles, Cinderella runs, upsets, droughts, dynasties, ageless wonders, ring chasers, homecomings, stacked draft classes and more.",
				],
				how: [
					'Each card has a "Why this story?" button with the numbers behind it. The Threads tab groups stories that belong together (a dynasty and the drought it caused). Filter by season, kind and order, or search.',
					"Stories need history: a new league has a handful of single-game stories in its first season, and the career and franchise stories appear as seasons pile up.",
				],
				examples: [
					{
						title: "Scoring explosion",
						text: [
							'"72 points in one night: Ben Benjamin put up 72 points, 9 rebounds and 12 assists for the Houston Apollos against the Miami Cyclones in 2026, a win, 136–131." The card links to the box score.',
						],
					},
				],
				images: [
					img(
						"storylines",
						440,
						"Storylines page with story cards such as Scoring explosion and Big triple-double",
						"Story cards from a first season. Each has a Why this story? button.",
					),
				],
			},
			{
				title: "Games to Watch (hype)",
				where:
					"Daily Schedule → Games to Watch; dashboard card; schedules; box scores",
				toggle: sw(
					"Games to Watch",
					"on",
					"on",
					"options: Games to Watch on Dashboard, Hype on Schedules and Box Scores, both on",
				),
				body: [
					"A 0–100 must-watch score for upcoming games with the reasons listed, and after the game a 0–100 rating of how it played out with a verdict on whether it lived up to the hype. Record chases lists players close to league or franchise records.",
				],
				how: [
					"Pre-game reasons raise or lower the score: playoff round and series state (elimination games, winner takes all), two winning teams, top-seed battles, playoff-line races late in the season, rivalries and past playoff meetings, star power, career milestones, heaters, revenge games, rookie duels and opening night. Two losing teams, stars out injured, back-to-backs and games that don't matter lower it.",
					"The game rating comes from the final margin, overtimes, lead changes, comebacks, clutch plays and the rarity of individual lines (a 50-point game counts by how often a game has a line that good).",
					"Both scores are calibrated on simulated seasons: about half of all games score under 50, one in twenty 85 or more. Labels go from Ordinary through Worth a look, Big game and Must-watch to Legendary.",
					'Verdict, four kinds (each worded a few ways): exceeded (the game rated 20+ above the hype and 50+, e.g. "Better than billed", or "A sleeper that delivered" for a low-hype game), fizzled (20+ below a hype of 40+, e.g. "Didn\'t live up to it", "Fell flat"), lived up (rating 50+, e.g. "Delivered on the billing") or quiet ("As billed, a quiet one"). The text adds the biggest reasons and what happened to the pre-game story lines.',
				],
				examples: [
					{
						title: "A 71 (Big game) preview",
						text: [
							"LA at DEN, 12-16 vs 21-7: third meeting this season, season series 1-1. Denver High have won 11 straight; Keshawn Kinne is on a heater (23.0 points a game over his last 5, 16.5 before that); star power: Josiah Thomas; battle of the rookies: the No. 3 pick meets the No. 23 pick.",
						],
					},
					{
						title: "Two verdicts",
						text: [
							'LA at MON, hype 68: "Delivered on the billing (hype 68, game 59, −9). Keshawn Kinne stayed hot with 25 points" — a little under the hype, but still a good game (59), so it lived up.',
							'HOU at WAS, hype 67: "As billed, a quiet one (hype 67, game 48, −19). The Houston Apollos won by 10, with no close finish and no big lines" — a rating under 50 that missed the hype by less than 20 is a quiet one rather than a flop.',
						],
					},
				],
				tips: [
					"Use Games to Watch to pick which game to watch live (Play → One day (live)).",
				],
				caveats: [
					"Record chases need a few seasons of history. Schedule badges are only computed for the next 8 games.",
				],
				images: [
					img(
						"hype",
						760,
						"Games to Watch page: upcoming games with hype scores and reasons, record chases and finished games with verdicts",
						"Coming up (left) with each game's reasons, and Did it live up to it? (right).",
					),
				],
			},
			{
				title: "Best Games & Top Plays",
				where: "Daily Schedule → Best Games",
				toggle: sw("Best Games & Top Plays", "on", "on"),
				body: [
					"The season's (or all time's) best games ranked by their post-game rating, and the top plays: game-winners, buzzer-beaters, late go-ahead shots, defensive stops, posters, alley-oops, chase-down blocks, heaves and run-cappers.",
				],
				how: [
					"Games are ranked by the same 0–100 game rating as Games to Watch, with its reasons (final margin, comebacks, star lines with their rarity).",
					"Plays come from the saved play-by-play and are worded like they were live. Games without saved play-by-play contribute their clutch plays from the box score instead.",
				],
				examples: [
					{
						title: "A 96 (Legendary) game",
						text: [
							'HOU 136, MIA 131 (day 20): Ben Benjamin scored 72 points on 20-of-38 shooting, 13-of-23 from three, "a 1 in 26,920,000 line"; final margin 5; Houston came back from 9 down after three.',
						],
					},
				],
				caveats: [
					"For speed, play-by-play is read for at most 120 games a season (the best-rated ones and every game with a clutch play). A past season's page is worked out in the background the first time, so it may take a moment.",
				],
				images: [
					img(
						"best-games",
						560,
						"Best Games page with ranked games and a Top plays list",
						"Best games with their reasons, and the season's top plays.",
					),
				],
			},
			{
				title: "Award Vote, Award History and award key stats",
				where: "Award Races → Award Vote / Award History tabs",
				toggle: `${sw("Award Vote", "on", "on", "options: Save Award Votes on, Simulated Vote Decides Awards off")}; Award History and key stats always on (all sports)`,
				body: [
					"Award Vote simulates a 100-member media vote for every regular-season award with real ballot points, so you see vote shares and first-place votes, not just a winner. Award Races shows each award's stat columns, also for past seasons, and Award History lists one award's winners in every season.",
				],
				how: [
					"Ballot points follow the NBA: MVP 10-7-5-3-1, other player awards 5-3-1, All-League teams 5/3/1 for a 1st/2nd/3rd team vote. Each voter weighs the award formula, the team record and scoring differently, plus availability, voter fatigue with the defending winner, a shared media narrative per candidate and personal noise. The Narratives column says what moved each candidate.",
					"During the season it is a projected vote; when awards are given the vote is saved (Save Award Votes), so past seasons show the same breakdown.",
					"By default the vote is nudged to agree with the formula's winner and never changes who wins. With Simulated Vote Decides Awards on, MVP, DPOY, ROY, 6MOY, MIP and the other league-wide player awards go to the vote's winner.",
				],
				examples: [
					{
						title: "A midseason MVP vote",
						text: [
							"Ben Benjamin (HOU) 66 first-place votes, 868 points, 86.8% share; Luke Jackson (MON) 27 first-place votes, 70.0%. Narratives: team success, scoring output, availability, media narrative.",
						],
					},
				],
				tips: [
					"Season Odds adds a Win% column to Award Races: the chance each candidate wins, from 5,000 simulated finishes.",
				],
				images: [
					img(
						"award-races",
						470,
						"Award Races with MVP, DPOY, ROY and Sixth Man tables",
						"Award Races: each award's own stat columns (Columns menu per award).",
					),
					img(
						"award-vote",
						520,
						"Award Vote tab with first- to fifth-place votes, points and share bars",
						"Award Vote: 100 voters, ballot points and narratives.",
					),
				],
			},
			{
				title: "Coach & Executive of the Year",
				where:
					"Award Races, Award History, History, Coaches, Front Offices; formulas in Award Settings",
				toggle: CORE,
				body: [
					"Two built-in awards given after the playoffs alongside MVP: Coach of the Year (head coaches) and Executive of the Year (general managers, including you; not in college leagues).",
				],
				how: [
					"Both are scored by formulas you can edit in Award Settings; they show in Award Races (with odds), Award History and the season's History page. Winning them counts toward a coach's or GM's Hall of Fame case (each Coach of the Year is worth 2 points of the coaches' 25-point line, each Executive of the Year 3 of the GMs').",
				],
			},
			{
				title: "Award formulas and the 65-game rule",
				where: "Award Settings, Award Races, History",
				toggle: CORE,
				body: [
					"Like the NBA's 65-game rule, MVP, DPOY, All-League and All-Defensive need 79% of the team's games (65 of 82; during the season, of the games played so far, so Award Races follow it). Set Min games % per award in Award Settings (blank = default, 0 = off).",
				],
				how: [
					"Default formulas: MVP goes to the best player by the advanced numbers (PER-based wins added, VORP, win shares, box plus/minus), with team record a modest extra; DPOY and All-Defensive are a defense composite (defensive box plus/minus, defensive win shares per minute, steals and blocks, and with tracking stats the tracking defense score, each capped so no single stat decides it, scaled by minutes), minus a little for heavy offensive usage so the MVP isn't automatically the best defender; Rookie of the Year weighs win shares and box plus/minus more and scoring volume less; Most Improved Player rewards better play (BPM, WS/48, PER, VORP), with more minutes alone counting half.",
					"All-League teams are picked by value with a light position rule (Balanced): 1 to 3 guards (PG, SG, G) and 1 to 3 bigs (FC, C) per team, so no four-guard or big-less team. Award Settings also offers Positionless (the NBA's current rule), One guard and Guards, forwards, center. Shooting guards are the scoring guards (positions read who sets up the others), so they make All-League teams about as often as point and combo guards. Ties go to the better team record, then win shares. Coach and Executive of the Year are regular-season awards: their default formulas no longer count playoff rounds.",
					"Older leagues whose awards still have the old default formulas use the new ones automatically; edited formulas are kept.",
				],
			},
			{
				title: "Clutch Player of the Year",
				where:
					"Award Races, Award Vote, Award History, History, player pages, Newspaper; formula in Award Settings",
				toggle:
					"A default award in new leagues (CPOY in Award Settings); an older league adds it with Award Settings → Actions → Add Clutch Player of the Year, or removes it like any award",
				body: [
					"Given after the playoffs with the other regular-season awards, from NBA clutch time: the last 5 minutes of the 4th quarter or overtime with the margin within 5 points (the Clutch tab of Player Stats).",
				],
				how: [
					"Score: clutch points / 12 + clutch plus/minus / 20 + clutch true shooting vs 55% (±3 at most, at 40%/70%; shrunk below 50 attempts) + 0.75 per game-winning or game-tying shot + usage / 10 − turnovers / 6 + 3 × team win%. Only players with 20+ clutch games who played 79% of their team's games (65 of 82, like the NBA rule) can win, at full weight from 60 clutch minutes.",
					"Game-winning and game-tying shots are counted from the season's clutch plays (since this version; the All-Star Game doesn't count). Seasons before the award simply have no winner. The newspaper's award tracker follows the race and the final edition writes up the winner.",
				],
			},
			{
				title: "League Achievements",
				where: "History → League Achievements; dashboard card",
				toggle: sw(
					"League Achievements",
					"on",
					"on",
					"options: Achievement Notifications, Achievements on Dashboard, both on",
				),
				body: [
					"Achievements unlocked by things that happen in your league, from single games to dynasties, rated common, rare, legendary or impossible by how often they happen in simulated leagues. Unlocks are announced as notifications.",
				],
				how: [
					"Rarity is measured on simulated random-players leagues: common happens more than 0.6 times a season, rare 0.15–0.6, legendary 0.025–0.15, impossible rarer than that.",
					'Tabs: Catalogue (filter by topic, rarity and status), Closest to unlocking, By franchise and Recent. Some achievements say "Not tracked in this league" until the data they need exists (playoff data, for example).',
				],
				examples: [
					{
						title: "A legendary unlock",
						text: [
							'"Heavyweight: a player weighs 280 pounds or more" (Legendary) unlocked in the league\'s first season; the page counted 51 of 1,119 tiers unlocked: 22 common, 17 rare, 12 legendary, 0 impossible.',
						],
					},
				],
				caveats: [
					"These are separate from your account achievements. Unlock history travels with league exports.",
				],
				images: [
					img(
						"league-achievements",
						520,
						"League Achievements page with unlock counts by rarity and the catalogue",
						"Unlocked tiers by rarity and the catalogue.",
					),
				],
			},
			{
				title: "Trade Grader",
				where:
					"Transactions → Trade Grader; grades on Trade Summary and Transactions",
				toggle: sw("Trade Grader", "on", "on"),
				body: [
					"Grades each side of every trade A+ to F by the win shares what it received produced for it, and notes titles won with players acquired in the deal.",
				],
				how: [
					"A player counts for his new team from the trade until he leaves it (re-signing keeps him counting); a pick counts the player drafted with it. Each side gets 3 win shares added before grading, so a swap of bench players grades near even.",
					"The grade is the side's share of the deal's win shares: 80%+ A+, 70% A, 63% A-, 57% B+, 43–57% B (an even trade is a B for both), 37% B-, 32% C+, 27% C, 22% C-, 15% D, below that F.",
					"Toggle Regular season + playoffs (default) or Regular season only; Trade Summary and the Transactions list follow your last choice. Tabs: Biggest wins & losses, Report cards (per team), Team report and By season.",
					"Expected and vs Exp: the grade the trade value at the time said each side would get (the AI's own math), and how much better or worse it turned out, so a grade doesn't simply reward luck. Trades made before this was added show –.",
				],
				examples: [
					{
						title: "Reading a grade",
						text: [
							'"A- PHO 2026 with VAN: got Mezie Conti, 3.0 WS, still there" — Phoenix gave up nothing, so its share is (3.0 + 3) / (3.0 + 0 + 3 + 3) = 67%: an A- (63%+). If Conti keeps producing, the grade climbs toward A+ (80%); the grade keeps changing while he is on the team.',
							'"B+ CLE 2026 with MIA: got Montel Sebastian, 4.4 WS; 2027 1st MIA not used yet; 2029 1st MIA not used yet" — Cleveland also got two Miami first round picks that count only once the players drafted with them play, so this grade can still move a lot.',
						],
					},
				],
				caveats: [
					"Trades less than a season old are mostly B's: there isn't enough on record yet. A pick not used yet counts once the drafted player plays.",
				],
				images: [
					img(
						"trade-grader",
						560,
						"Trade Grader with biggest wins of all time and grade badges",
						"Biggest wins and losses, all time.",
					),
				],
			},
			{
				title: "Contract Value",
				where: "League Finances → Contract Value; player salaries",
				toggle: sw("Contract Value", "on", "on"),
				body: [
					"A value index for every contract (what a team paid against the regular-season win shares it got back), with the league's biggest bargains and albatrosses.",
				],
				how: [
					"The league rate is the win shares per dollar of the whole league that season. A contract's value index is his win shares per dollar against that rate (100 = average); surplus is his win shares above what the league rate buys with the same money.",
					"Tabs: Best & worst seasons, Contracts (whole deals), Dead money (paid to released players), Team efficiency, Bargains by season, Albatross deals and Contract year (do players play better in the last year?).",
				],
				examples: [
					{
						title: "A bargain season",
						text: [
							"Luke Jackson, MON 2026: $33.04M salary, 21.8 win shares, surplus +13.3 WS, value index 257 (2.57× what the league average dollar bought).",
						],
					},
				],
				caveats: [
					"Only completed seasons are ranked, so the page is empty until the first regular season is over.",
				],
				images: [
					img(
						"contract-value",
						560,
						"Contract Value page listing the best and worst value seasons",
						"Best and worst value seasons after one season.",
					),
				],
			},
			{
				title: "Timeline",
				where: "League History → Timeline",
				toggle: sw("League Timeline", "on", "on"),
				body: [
					"Season by season: champions, MVPs, the newspaper's lead, top storylines, achievements, records, biggest trades and comebacks, each linking to its source.",
				],
				how: [
					"Filter by season range, kinds (remembered per browser), team and a text search. Entries from the Newspaper, Storylines and League Achievements are left out while those features are off.",
				],
				images: [
					img(
						"timeline",
						560,
						"Timeline page with kind filters and the 2026 entries",
						"Timeline of the first season: champion, MVPs, headline, trades and achievements.",
					),
				],
			},
			{
				title: "Records Book",
				where: "League History → Records Book; player pages (Rankings)",
				toggle: sw(
					"Records Book",
					"on",
					"on",
					"options: Record News on, Player Page Rankings on",
				),
				body: [
					"Top-10 lists for career, single-season, per-game, single-game, playoff and team records, for the league or one franchise, raw or era-adjusted.",
				],
				how: [
					"Active holders get a badge, marks set this season are highlighted, and records broken this season are flagged with the previous holder. Season records show their progression.",
					"Era-adjusted puts every season's stats on the scale of the league's average season (counting stats by the per-team-game average, percentages by the league rate), so a high-pace era doesn't own every list. League Leaders has the same toggle.",
					"Record News: a news item and notification when a league record falls (career totals once the old mark is meaningful, single-season, single-game, wins, winning streaks of 10+).",
					'Player Page Rankings: a Rankings section on player pages ("5th all-time in points (31,204)", "Franchise leader in assists for the Boston Celtics", with the gap to the next player up for active players).',
				],
				caveats: [
					"Single-game highs and streaks only cover games simmed while box scores existed.",
				],
				images: [
					img(
						"records-book",
						520,
						"Records Book with career points, rebounds and assists leaders and active badges",
						"Career records in a first season: active holders get a badge.",
					),
				],
			},
			{
				title: "Milestones",
				where:
					"Player Stats → Milestones; dashboard Milestone Watch card; news",
				toggle: sw(
					"Milestones",
					"on",
					"on",
					"options: Milestones on Dashboard on, Milestone Notifications on",
				),
				body: [
					"Active players close to a career mark or to passing someone on the all-time top 100, with their pace and the projected game (date and opponent).",
				],
				how: [
					"Pace is this season's per-game rate (last season's before 10 games) times the share of his team's games he plays. Horizon: this season, or a season and a half.",
					"Milestones reached by your players are news with a notification; big ones (20,000 points, 10,000 rebounds...) are news for anyone.",
				],
				examples: [
					{
						title: "A projected pass",
						text: [
							"Elishua Moore (PHO), 721 career points: needs 11 to pass Adam McGee (731) for 5th all-time; pace 25.8 a game; projected Game 29, day 59 at STL.",
						],
					},
				],
				images: [
					img(
						"milestones",
						440,
						"Milestones tab with players chasing all-time ranks, their pace and projected game",
						"Up next: who passes whom, and when.",
					),
				],
			},
			{
				title: "Rivalries and rivalry stories",
				where: "Head-to-Head → Rivalries; Team History Rivals card",
				toggle: `${sw("Rivalries", "on", "on")}; Rivalry Stories always on`,
				body: [
					"A rivalry score for every pair of teams, built from playoff meetings, close games, division ties and star duels, decaying over time. Each pair page has a timeline and stories, which also feed the Newspaper, Storylines and Games to Watch.",
				],
				how: [
					"Playoff meetings count most (the Finals most, long series and upsets more), then an even regular-season head-to-head, close games (3 points or fewer, or overtime), same division or conference, star duels (a 25+ scorer on both sides in a playoff game) and a bonus for meeting last season. Everything fades with a 6-season half-life.",
					"Tiers: Mild, Simmering (10+), Heated (22+), Bitter (40+).",
					"A pair page shows the all-time record, streaks, playoff history, best and closest games, player duels, players who crossed the rivalry and coaching matchups.",
				],
				examples: [
					{
						title: "A young rivalry",
						text: [
							"Montreal Beavers vs. Toronto Raccoons, Mild (4): never met in the playoffs; Toronto leads 2-1; score: playoffs 0, regular season 0.5, close games 0.6, division/conference 3, star duels 0, recent 0. Best game: MON 118 @ TOR 120 OT, Luke Jackson 44 points.",
						],
					},
				],
				caveats: [
					"Close games and star duels only count seasons whose box scores are kept. A relocated franchise stays the same team.",
				],
				images: [
					img(
						"rivalries",
						560,
						"Rivalries page for one pair: score breakdown, timeline, all-time record and memorable games",
						"One pair's rivalry page.",
					),
				],
			},
			{
				title: "Series Recaps, Bracket Archive, Bracket Challenge",
				where: "Playoffs tabs; Recap link on each series of the bracket",
				toggle: `${sw("Series Recaps", "on", "on")}; Bracket Archive and Bracket Challenge always on`,
				body: [
					"Series Recaps: game by game results, series leaders and MVP, turning points, upsets and comebacks for every playoff series. Bracket Archive: every past bracket in compact form. Bracket Challenge (not in college leagues): fill in your picks once the first round is set and score per round.",
				],
				how: [
					"A recap's headline and text are generated from the series: the average margin, close games, the swing game, the closeout, the biggest comeback and stored clutch plays. A conference finals MVP is named in that series' news and recap.",
					"Series storylines (Revenge, Rematch, Rivalry, First meeting) come from the two teams' playoff meetings in the last 10 seasons.",
					"Bracket Challenge scoring: 10 points per correct pick in the 1st round, 20 in the 2nd, 40 in the conference finals, 80 in the Finals (320 possible); your score goes in the news after each round.",
				],
				steps: [
					"Play until the end of the play-in tournament (Play → Until end of play-in tournament).",
					"Open Playoffs → Bracket Challenge and click the winner of every series through the Finals; changing an early pick clears the later picks that no longer fit.",
					"Your picks lock when the first game starts.",
				],
				examples: [
					{
						title: "A Finals recap",
						text: [
							'"Turtles beat the Apollos 4-2": the No. 2 seed beat the No. 1; average margin 19.7 points, 1 of 6 games decided by 5 or fewer. Turning points: Game 5, the Apollos won by 63, 149-86; Game 6 went to overtime, the Turtles won 130-117.',
						],
					},
				],
				images: [
					img(
						"series-recap",
						620,
						"Series Recaps tab with the bracket list and a Finals recap",
						"A Finals recap: headline, game by game, turning points and series leaders.",
					),
				],
			},
			{
				title: "League Eras & rule-change votes",
				where: "League History → Eras; news",
				toggle: sw(
					"League Eras",
					"on",
					"off",
					"options: Rule-Change Votes on, Your Rule-Change Vote Auto",
				),
				body: [
					"The league's style (three-point tendency, pace, foul rate, offensive rebounding) drifts slowly from season to season, naming eras. With votes on, rule changes are put to a vote of the teams.",
				],
				how: [
					"Each offseason the four style settings take a small random step, pulled back toward normal and nudged toward what the best teams did (if contenders shot more threes, threes trend up). Eras get names like Pace & Space era, Grind-It-Out era, Three-Point era or Balanced era; notable shifts are news.",
					"Rule-change votes (at most one a season, none within 3 seasons of the last): heavy tanking can bring flatter lottery odds, a superteam paying the tax a higher tax rate, a three-point share far from normal a moved line. Two thirds of the teams must vote yes; your vote is Auto (your team's interest), Always yes or Always no.",
				],
				caveats: [
					"Rule-change votes are not held in college leagues. It also lets a real-player league keep evolving after its real seasons run out.",
				],
			},
			{
				title: "Hall of Fame ballot, Watch, Wing and Ring of Honor",
				where: "Hall of Fame → Watch / Ballot tabs; player pages; Team History",
				toggle: sw(
					"Hall of Fame Ballot",
					"on",
					"off",
					"options: Hall of Fame Waiting Period 3 seasons, Veterans Committee on",
				),
				body: [
					"Instead of being inducted the moment they retire, players go on a yearly ballot after a waiting period. The Watch tab tracks active and retired candidates. The Hall adds coaches and executives, induction speeches and plaque text; Team History gets a Ring of Honor.",
				],
				how: [
					"The ballot: 400 simulated voters judge each candidate's Hall of Fame score (with voter noise); 75% gets him in, under 5% drops him, and he can stay up to 10 years. First-ballot locks (15%+ over the line) are announced at the end of the regular season, and a Class of news item covers the induction ceremony.",
					"The Veterans Committee meets every few seasons and inducts one or two of the best players who fell off the ballot.",
					"Hall of Fame Watch: each player's score per 100 of the line and a projected final score from his last three seasons and an age curve, with his chance of getting in. The player page has a one-line summary.",
					"Coaches and executives get in by wins, titles, Coach/Executive of the Year awards and playoff trips. The Ring of Honor lists retired jerseys and Hall of Famers who played or coached for the team.",
				],
				examples: [
					{
						title: "A Watch line",
						text: [
							'"Hall of Fame Watch: 36% chance (score −18 of 100, projected 83)" — he hasn\'t built a case yet (a negative score this early is normal), but at his current level he projects to 83% of the line, so the odds are against him unless he improves or lasts longer than expected.',
						],
					},
				],
				caveats: [
					"College leagues have a separate College Hall of Fame (always on). Turning the ballot off inducts every worthy player still waiting.",
				],
				images: [
					img(
						"hof-watch",
						480,
						"Hall of Fame Watch tab listing active players with score, projection and chance",
						"Hall of Fame Watch: score, projection and chance for active players.",
					),
				],
			},
			{
				title: "Statistical Feats: filters, rarity, team feats and streaks",
				where: "Stats → Statistical Feats",
				toggle: sw("Feat Rarity & Streaks", "on", "on"),
				body: [
					"Filter feats by type and game type, switch to a Leaderboard, and see each feat's rarity, Feat Score and notes. Team feats and Streaks tabs track team performances and running streaks.",
				],
				how: [
					'Rarity labels are written when the feat happens: "first 60-point game in league history", "first 60-point game since 2041", "3rd quintuple-double ever", "career-high 52 points".',
					"Feat Score normalizes a line for the league's era and settings (game length, scoring environment) so feats from different seasons can be ranked.",
					"Team feats: 150+ points, 25+ threes, 30-point comebacks. Streaks: consecutive games with a triple-double, double-double or 30+ points, with running counters and the longest ever; news at 3 straight triple-doubles or 5 straight 30-point games.",
				],
			},
			{
				title: "Season Odds and Power Rankings",
				where:
					"Standings, Power Rankings, Playoffs, Award Races, Draft Lottery",
				toggle: `${sw("Season Odds", "on", "on")}; Power Rankings changes always on (all sports)`,
				body: [
					"1,000 simulations of the rest of the season give playoff and title odds on Standings and Power Rankings, series odds on the bracket, a Win% column on Award Races and a what-if simulator on the Draft Lottery.",
				],
				how: [
					"Each remaining game is decided from team strength: the team rating of the current roster (ignoring injuries of 10 days or less), blended with point margin as games are played (margin counts gp / (gp + 25)), plus home court. Playoffs are seeded with the league's own rules.",
					"Standings' Season odds table: projected wins and losses, playoffs, play-in, a seed distribution, and the chance to reach the semifinals, Finals and win the title.",
					"Power Rankings count playoff results once the playoffs start; hovering a rank explains it (roster, injuries, point margin, recent form, playoff run, each against the league average).",
					"Draft Lottery what-if: move teams up or down the lottery order or pick another lottery format, then Run lottery for exact odds and a 20,000-lottery simulation.",
				],
				examples: [
					{
						title: "Reading the odds",
						text: [
							"Atlanta, 16-12 after 28 games: projected 44.4-37.6, 79% to make the playoffs, 44% to land in the play-in, 7% to reach the semifinals, under 1% to win the title. Pittsburgh at 21-6: 62-20, 100% playoffs, 31% title.",
						],
					},
				],
				caveats: ["Current season only. Tiebreakers are approximated."],
				images: [
					img(
						"season-odds",
						560,
						"Season odds table below the standings with playoff, seed and title odds",
						"Standings → Season odds.",
					),
					img(
						"playoffs-odds",
						620,
						"Playoff bracket with each team's chance to win its series",
						"Series odds next to each matchup on the bracket.",
					),
				],
			},
			{
				title: "Unretirements",
				where: "Happens at the start of free agency; news",
				toggle: sw(
					"Unretirements",
					"off",
					"off",
					"options: chance 10%, minimum retirement age 35, ovr boost 3–6",
				),
				body: [
					"Once a season a recently retired veteran may come out of retirement as a free agent, a little rusty but with a small ratings boost.",
				],
				how: [
					"When free agency starts, with the chosen chance one player comes back: someone who retired at the minimum age or older, one to three seasons ago, who is 40 or younger now and not in the Hall of Fame. Better players are likelier to be the one. His ratings age through the seasons he was away, then get a boost between the min and max. Not in college leagues.",
					"The news says why he's back (chasing the ring he never won, healthy again after the injury that ended his career, or he still has something left) and the comeback goes on the timeline. A jersey retirement ceremony still to come is called off, and a number a team already retired for him goes back into circulation (the same for a God Mode or real-player comeback).",
				],
			},
			{
				title: "Career Endings",
				where:
					"News (League → News), pop-ups for big retirements, player pages (Final season badge, Retired line, After playing)",
				toggle: sw(
					"Career Endings",
					"on",
					"off",
					"option: Medical Retirement Cap Hit off",
				),
				body: [
					"How careers end, told in the news: why a player retired, farewell seasons, a veteran's last dance, jersey retirement ceremonies and what former players do next.",
				],
				how: [
					'Retirement news: "X retired after 15 seasons (age 37): 3x All-Star, 1 title." with the reason (age, declining play, injuries, a medical retirement, going out on top after a title, a farewell season, no contract offers, or leaving to play overseas for a young free agent) and the money he walks away from if he had seasons left. Notable careers (an All-Star game, an MVP, the Hall of Fame or 10+ seasons) score higher in the news; big ones (3+ All-Star games, an MVP, the Hall of Fame) pop up, and so does a notable one on your team. The player page shows "Retired 2031 at 37 (injuries)".',
					"Farewell seasons: in the preseason a rostered veteran (35+) in the last season of his contract may announce it will be his last (likelier with age, when he's well below his peak, and for stars). He gets a Final season badge on his page and retires when the season is over.",
					"Last dance: when free agency starts, a useful veteran free agent (34+, ovr 45+) coming off a contract may say he'll play one more season, his last. Until then his mood likes contenders (+1.5) and dislikes losing teams (-1), and he asks a contender for 15% less. If nobody signs him he retires before the season.",
					"Jersey ceremonies: an AI team retires a great player's number one to three seasons after he retires, at its home opener, with a news item (instead of the moment he retires). If he comes back first, it's called off.",
					"Post-career paths: some former players with 4+ seasons become TV analysts (stars and Hall of Famers most often), team ambassadors for the team they played 8+ productive seasons for (more often if loyal), or scouts (high basketball IQ, long careers). Shown under After playing on the player page, with news for notable ones. Coaching and front office jobs are separate (Former players in Coaching Staff).",
					"Medical Retirement Cap Hit (option, off): a player who takes a medical retirement with seasons left still counts against his team's payroll for one more season (shown like a released player's salary), and the rest comes off.",
				],
				caveats: [
					"Scouts from this are a label and a news line: they don't join the team's scouting staff or change its scouting.",
					"The farewell tour is in the news and on the player page; there is no special play-by-play line for his road games.",
				],
			},
			{
				title: "Extra Frivolities",
				where:
					"Tools → Frivolities; tabs of Draft History, League Finances, Relatives, Jersey Numbers",
				toggle: sw("Extra Frivolities", "on", "on", "all sports"),
				body: [
					"Redraft, Draft Pick Value, Jersey Numbers by Team, Family Trees, League Economics and Home Court, plus the Draft Lottery what-if simulator outside basketball.",
				],
			},
			{
				title: "Franchise reboots",
				where: "God Mode → Manage Teams; news; Newspaper",
				body: [
					"Moving, renaming or rebranding a team in God Mode creates news with a fan reaction (hype decides whether the new city sells out), and the newspaper runs a history feature on the franchise. Records, banners, rivalries and Team History carry over, since a franchise stays the same team.",
				],
			},
		],
	},
	{
		id: "sim",
		title: "Game simulation",
		intro:
			"The basketball game sim is heavily reworked. Nearly all of this is the core model (always on); league-wide averages (points, pace, shooting) stay NBA-like, what changes is who does what and why.",
		entries: [
			{
				title: "Play-by-play",
				where: "Live game view; box scores",
				toggle: `${sw("Play-by-Play Flavor", "on", "on")}; ${sw("Play-by-Play in Live Games", "on", "on")}; ${sw("Play-by-Play in Box Scores", "on", "on", "Always show / Show on button press")}; Save Play-By-Play: all games; my team's games, other games for a week (new-league default); my team's games; none`,
				body: [
					"Varied, ratings-aware wording for every play: shot types, passes, fouls with foul counts, the bonus, runs, milestones, quarter summaries, starting lineups at the tip and real charges. Text only: results are identical with or without it.",
				],
				how: [
					"Saved play-by-play costs about 7 KB per game and is deleted with its box score; it feeds Best Games' top plays and the box score's Play-by-Play tab.",
					"The stakes are called too: the playoff series score at the tip (Game 7, elimination and closeout games), where the series stands at the final horn, the season series, a rematch of last season's playoffs, and clutch time in a close finish.",
					'Hotheads (low temper) talk trash after dunks and blocks and jaw with opponents after fouls, more in the playoffs, in rivalries and in close games late. Bench players who get hot get their own lines ("X is feeling it off the bench").',
					'Named sets (Chicago, floppy, zipper, the Iverson cut, drag screens, resets, the defense\'s pick-and-roll coverage, inbound and after-timeout plays), transition reads (the trailer, the hit-ahead pass, nobody back), stops in a row, "third chance on the trip", free-throw streaks and pressure free throws, careless stretches, cold-shooter returns, quarter highs, 20-20s, halftime numbers, the closing five and comeback finals: all read off the plays the sim logged.',
					'With Matchup Defense on, each shot knows its primary defender (and the help defender at the rim), so a defender gets his own night ("X has held Y to 1-for-7 tonight", blocks and steals on the same man, help-side blocks and rotations). A player back from an injury is noted at the tip or when he checks in ("returns tonight after missing 12 games with an ankle injury"), and at his first basket. Flashy wordings (posters, sky-high rebounds, chase-down blocks, no-look passes, logo threes) are rare and need the ratings for them.',
					"More matchup storylines (a shooter locked up or torched by one defender, a defender's stops in a row, a guard going at the same big again, two defenders sent at a hot star), hustle tallies, a rotation change, stat graphics (\"5-for-6 at the rim tonight\"), rest nights, career milestones within reach, clinched or eliminated teams late in the season, the home crowd by the team's hype and a closeout game's last minute. Every kind of line has at least six wordings, and a game uses a wording again only once the others are spent.",
				],
				tips: [
					"New leagues keep other teams' play-by-play for a week (League Settings → General → Save Play-By-Play). For the least storage in a long league, save it for your team's games only.",
				],
			},
			{
				title: "Realistic possessions",
				toggle: CORE,
				body: [
					"A 24-second shot clock (14 after an offensive rebound), fast breaks and half-court possessions, late-clock shots and shot-clock violations, holding for the last shot, 2-for-1s and intentional fouling late in games. Box score averages stay about the same.",
				],
			},
			{
				title: "Technical & flagrant fouls, suspensions",
				toggle: CORE,
				body: [
					"Rare technicals (1 free throw, possession unchanged), flagrant fouls (2 free throws and the ball) and ejections, shown in box scores and as TF/FF columns. Repeat offenders face league discipline (fines and suspensions), marked next to the player's name.",
				],
				how: [
					"A player's Temper trait drives how many technicals he and the players around him pick up: hotheads draw more, cool heads fewer.",
				],
			},
			{
				title: "Smarter shots, spacing and defense",
				toggle: `${CORE}; ${sw("Shot Zones", "on", "off")}`,
				body: [
					"Ratings are rebalanced (inside and mid-range scoring now matter), drives and assists depend on spacing and creators, defenders are matched to opponents and hunt mismatches, and a center protects the rim more than a guard. Shot zones and expected FG% are tracked for every shot.",
				],
				how: [
					"Game Sim Fixes: offensive IQ steers players away from bad mid-range jumpers instead of making them miss more; good post scorers and mid-range shooters are more efficient, not just busier; the trailing team's comeback boost is smaller.",
					"Spacing & Shot Creation: the three-point threat of the four teammates around a driver makes drives more likely and easier to finish; two or more non-shooters cramp the paint. Each shot has a creator: threes are mostly assisted, shots at the rim about 60%, post-ups and mid-range jumpers about 40%.",
					"Matchup Defense: at each substitution defenders are matched by threat and fit (perimeter defenders on guards and wings, interior defenders on bigs). A shot is defended partly by his man and partly by help, so weak defenders get attacked; switching and versatile defenders limit mismatches, drop coverage gives up pull-ups.",
					"Position-aware team ratings: the biggest players count for rim protection and rebounding, the ball handlers for ball handling, the smaller players for perimeter defense.",
					"Rim protection reads the protector's interior defense (idef, or defensive IQ without expanded ratings) more than his height, so a smart interior defender protects the rim better than a taller one who isn't.",
					"Realistic play types (fewer post-ups, more pick-and-roll and isolation, more putbacks), realistic turnovers (about 14.5 per team game) and Game Flow (contest levels, help defense, runs and coaching adjustments) round it out.",
					"Shot Zones: every shot gets a sub-zone (dunk, layup, cut, floater, long two, corner or above-the-break three) and an expected FG% (xFG) from its zone, the defense, an assist and spacing. The player page shows a shot chart vs. the league and his position, and his shot quality (xFG% vs actual FG%).",
				],
				tips: [
					"Build for spacing: one non-shooter is fine, two in the same lineup shrink everyone's driving lanes. A rim protector matters more than his block total suggests.",
				],
			},
			{
				title: "Shot Share Model and breakout nights",
				where:
					"Roster (Shots column: More / Normal / Fewer shots); player page Shot diet; box score",
				toggle: CORE,
				body: [
					"Who takes the shots depends on role, hot hands, mismatches and double teams. You can set each of your players to take more or fewer shots on the Roster page. Role and bench players occasionally have breakout scoring nights.",
				],
				how: [
					"Each five on the floor has a 1st, 2nd and 3rd option. A scorer's share is set against his five (a middling scorer among role players gets more, five scorers spread it), the offense feeds a hot hand and hunts the weakest matchup, elite defenders take shots away from their man, non-shooters are sagged off, and late in the shot clock the ball goes to the best creator. Stars above a share threshold get doubled and kick it out.",
					"Game plan: More shots is ×1.2 on his share of the draws, Fewer ×0.8. AI coaches set their own players' plans.",
					"Breakout nights: role players' volume moves night to night with their form, injuries to the top 5 open shots, and a hot bench player gets more minutes from the coach (until the defense keys on him past about 21 points). About one game in 300 a role player has a career night.",
					"Shot diet (player page): where his field goal attempts came from — normal draw, created for himself (P&R / iso), putbacks, late clock, hot hand, double-team kick-outs and mismatch hunting — with the share of his makes that were assisted. Missed shots that drew a foul are not attempts and are not counted.",
				],
				steps: [
					"Open Roster and find the Shots column next to playing time.",
					"Pick More shots for a scorer you want featured, Fewer shots for a role player who forces it.",
					"Check his Shot diet on the player page after a few games.",
				],
				caveats: [
					"More shots also means tougher shots: a player pushed far above his natural share loses efficiency, and a gentle season correction pulls back a share that runs far above his role.",
				],
			},
			{
				title: "Shot profiles & defensive schemes",
				where:
					"Roster page (next to the Shots plan); Coaching Staff → Offense tab (Defensive scheme)",
				toggle: sw("Shot Profiles & Defensive Schemes", "on", "off"),
				body: [
					"Pick a shot profile for each player (or let the coach choose) and a team defensive scheme that changes what shots opponents get.",
				],
				how: [
					"Profiles: Normal, Hunt threes, Attack the rim, Stay out of the post, Mid-range green light. Each tilts the kinds of shots he takes by at most ±30%, with a small make penalty when it goes against his ratings.",
					"Schemes: Standard, Drop, ICE, Blitz / hedge, Zone, Run them off the line. Each shapes the opponent's shot mix (separately for self-created shots and shots off a pass), a few makes, turnovers and rebounding, on top of the head coach's defense system.",
				],
				examples: [
					{
						title: "Matching a scheme to the opponent",
						text: [
							"Against a team of three-point shooters, Run them off the line takes away threes and gives up drives; against a pick-and-roll heavy team, Blitz / hedge forces the ball out of the handler's hands at the cost of open rolls.",
						],
					},
				],
			},
			{
				title: "Rotations and coach decisions",
				where:
					"Roster page (Let coach decide, coach decides: Starters / Rotation order / Minutes / Matchup changes); box score coach's note",
				toggle: CORE,
				body: [
					"The coach plans minutes before tip-off, handles foul trouble, garbage time and closers, and decides starters and rotation order from his Game Prep and Player Management ratings. You choose which of those calls are his on your team.",
				],
				how: [
					"Minutes plan: by rank in value, about 42 / 41 / 39 / 36.5 / 33 / 18 / 13.5 / 9.5 / 6 minutes, a little more for a star, max 42 (stars end up near 38, starters about 31.5). In the regular season nobody goes past about 43 minutes in regulation, close game or not, and past 44 the coach looks for a sub in overtime. Playoffs: an 8-man rotation with stars at 38–43 minutes, tighter in elimination games.",
					"Foul trouble by NBA rules of thumb: 2 fouls in the 1st quarter sits him to about 6:00 of the 2nd, 3 in the first half to halftime, 4 in the 3rd quarter to about 8:00 of the 4th, 5 until the last 5 minutes. Coaches who ride foul trouble or go by the book shift those lines.",
					"Closers: in the last 5 minutes of a game within 10, the best valid lineup (2 guards or a PG, 2 forwards or a C) plays. Blowouts empty the bench by value.",
					"Game by game the coach reads the opponent: a bigger lineup against a big team, a defensive stopper on their best scorer, more minutes for shooters against a weak perimeter defense, rest nights for older stars, roles earned or lost on recent form, development minutes on a rebuilding team, and halftime and between-game changes in the playoffs. His Game Prep decides how well he reads; Player Management how he handles roles, promises and egos.",
					"The box score header has a coach's note for each team explaining tonight's calls.",
				],
				steps: [
					"On Roster, Let coach decide hands the lineup to the coach once; Always let coach decide keeps it with him.",
					"Below it, tick which areas the coach decides: Starters, Rotation order, Minutes, Matchup changes. Unticked areas are yours: your order and playing time buttons are respected.",
					"Next game's lineup: Coach's choice, or a one-game preset (Big, Small, Defense, Closing lineup, Rest night) that is cleared after the game.",
					"Overrule the coach in 35%+ of games (after 10) and the page warns that he'd like more say.",
					"Promised roles from contract negotiations (starter, or a 15+ minute rotation spot) are kept by AI coaches and affect mood if you break them.",
				],
				examples: [
					{
						title: "Coach's notes in a box score",
						text: [
							'CIN coach: "A slow opponent: a tighter rotation tonight." ATL coach: "Gregory Cornelius has earned a bigger role with his recent play. Marios Alexandrou draws the assignment on Amare Dugat. Their perimeter defense is weak: more minutes for the shooters."',
						],
					},
				],
				images: [
					img(
						"roster-coach",
						760,
						"Roster page with team systems, Let coach decide and the four coach-decides checkboxes",
						"Roster: the head coach's systems, Let coach decide and what the coach decides.",
					),
					img(
						"boxscore-header",
						250,
						"Box score header with game hype, both teams' systems and coach's notes",
						"Box score header: hype and game rating, both systems and the coaches' notes.",
					),
				],
			},
			{
				title: "Coaching systems and offensive emphasis",
				where:
					"Coaching Staff → Offense tab; team page; Coach's notes; Staff Report",
				toggle: CORE,
				body: [
					"Every head coach runs an offensive and a defensive system that fit some rosters better than others and take time to install. Offensive emphasis dials (or a preset) steer what play types your team looks for.",
				],
				how: [
					"Offense systems: Motion, Pace & Space, Heliocentric PnR, Post, Isolation, Princeton, Seven Seconds or Less. Defense systems: Switch Everything, Drop Coverage, Blitz, Pack the Paint, Zone, Full-Court Press. They change shot mix, pace, transition, usage, turnovers forced, fouls and the offensive glass. Systems change how a team scores much more than how much.",
					"Coaches matter: an elite head coach is worth about 6 wins a season over a poor one with the same roster. The Coaches page's Impact column is each head coach's career wins per 82 games above his teams' preseason expectations. AI owners can fire a struggling coach at the All-Star break; an interim takes over.",
					"Scheme fit (0–100 on the Coaching Staff page) compares each player's shooting, inside game, handling, passing, athleticism, versatility, rim protection, perimeter defense, rebounding, IQ and length with what the system needs; the page names who helps and who hurts.",
					"Installation: a new system takes part of a season to install (shown as a percentage); a team familiar with it from the coach's mentor installs faster.",
					"Offensive emphasis dials (each −1 to 1): pick-and-roll, isolation, post-ups, spot-up & movement shooting, transition & pace, inside vs. outside. Presets: Balanced, Five-out, Pace and space, Post-centric, Heliocentric star, Motion. Each dial moves its play type's share by up to about 30%; fitting the roster helps a little, fighting it hurts a little.",
				],
				steps: [
					"Open Coaching Staff → Offense. Who sets it: Auto (the head coach), Suggest or Manual.",
					"In Manual, pick a preset or move the dials. Each dial shows your roster's strength for it (in SD vs. the league).",
					'Compare with This season\'s play types: frequency and points per possession against the league. The page suggests changes ("Your roster scores 0.93 PPP in spot-ups (league 0.85) but runs it 26% of the time; suggest more spot-ups").',
				],
				images: [
					img(
						"offense",
						720,
						"Offense tab with the defensive scheme, who sets it, the emphasis dials and this season's play types",
						"Offense tab: scheme, dials with roster strength, and the play-type report.",
					),
				],
			},
			{
				title: "End-of-game intelligence",
				toggle: CORE,
				body: [
					"Coaches manage the end of games: a timeout to stop a 10-0 run, offense and defense substitutions in the last minute of a close game, intentional fouls on the worst free throw shooter on the floor, a foul when up 3 with a few seconds left, isolations for the closer and the last timeout saved for when it matters.",
				],
				how: [
					"Better game managers (Game Prep, game management) do these more reliably; quick-trigger coaches use their run-stopping timeouts sooner.",
					"A player one foul from fouling out is subbed out for a defender on defense-only possessions in the last minute and comes back on offense.",
					'Rotations: in the playoffs the 9th and 10th men barely play outside blowouts; in the regular season nobody but the stars passes about 40 minutes in regulation unless the game is close late. Rebuilding AI teams give their young players more minutes, and a rested player shows as "DNP - Rest" in the box score.',
				],
			},
			{
				title: "Star & clutch calibration",
				toggle: CORE,
				body: [
					"Stars draw more defensive attention the more of the offense they carry (and open teammates up a little), and in clutch time (last 5 minutes, within 5) defenses tighten and stars take over, so superstar efficiency and close-game records stay in the NBA's range.",
				],
				how: [
					"Clutch traits (Clutch, Late-game IQ, Temper, Veteran savvy) shift a player's makes and turnovers in exactly these moments.",
				],
			},
			{
				title: "Load, fatigue & venue",
				toggle: `${CORE} (option: Referee Crews, on)`,
				body: [
					"Tired players fade faster and get hurt more often, back-to-backs and 3-in-4s wear teams down, the visitors carry travel fatigue, and home court is split into a base part, the crowd and a small referee lean. New leagues start with a home court advantage of 0.7 (home teams win about 55%, as in recent NBA seasons) and on the latest season's Game Simulation preset, so a new league scores like the modern NBA (about 112-115 points a team game).",
				],
				how: [
					"The fatigue penalty steepens as energy runs low. The crowd is bigger with a hyped team, in the playoffs and for holiday, national TV and rivalry games; the home team gets about 3% more free throws. The league home win percentage stays the same on average.",
					"Referee Crews: each game's referees call it about ±7% tighter or looser than average.",
					"Teams that clinched the top seed or are eliminated rest their older and injury-prone top players more in the last 10 games.",
				],
				tips: [
					"The Travel & Sports Science budget (Front office) softens travel, back-to-back and 3-in-4 fatigue.",
				],
			},
			{
				title: "Injuries",
				where: "Player page; Roster; Injuries page; Schedule (B2B)",
				toggle: CORE,
				body: [
					"New basketball leagues use twice the stock injury rate. Players return from long injuries on a minutes restriction with a period of re-injury risk, injury types depend on position and body type, and every injury comes with an outlook range, game-time decisions and, for major ones, a surgery vs. rehab choice.",
				],
				how: [
					"Minutes restriction: after an injury of 5+ games he comes back for about a third as many days (2–10) starting at about 55% of his normal minutes. For 15 days after an injury of 2+ games his risk is higher (up to 1.8×, fading), often the same body part.",
					"Injury prone: about 7% of players, plus anyone with 5+ multi-game injuries in three seasons (10 at the new-league rate), get hurt 1.4× as often (a badge on the player page). The Durability trait multiplies the rate too.",
					"Back-to-backs: the second night (marked B2B) is 1.15× riskier and more tiring. AI teams rest veterans on it; you can turn load management on for the team (Roster, below Play Through Injuries) or a player (his page).",
					'Outlook: 4+ games out shows a range ("4-6 games", "2-4 weeks", "3-6 months") and an expected return day; a better health budget narrows it. Each day an injury can have a setback or be ahead of schedule (1.5% each).',
					"Game-time decisions: 1 game away is Questionable (plays half the time), 2 Doubtful (a quarter), 3 Out (day-to-day).",
					"Surgery vs. rehab for major injuries of 15+ games: surgery is 15% longer but costs less athleticism and shortens the re-injury window; rehab is 15% shorter with a bigger permanent loss.",
				],
				examples: [
					{
						title: "A sprained ankle",
						text: [
							'Out 8 games, shown as "1-3 weeks". When it heals he plays about 3 days on a restriction (55% of his minutes, easing back), then has a higher chance of re-injuring the ankle for the next 15 days. At 1 game away he is Q: a coin flip whether he plays, and if he does, he plays through it with reduced ratings.',
						],
					},
				],
				tips: [
					"God Mode → Injuries has the Injury Rate (new leagues start at 0.00025, twice the stock 0.000125).",
				],
			},
			{
				title: "Advanced tracking stats",
				where:
					"Player Stats tabs; player page; box score (Defense); Records Book; Team Stats → Lineups",
				toggle: `${CORE} (Keep Career Tracking for Retired Players: always on)`,
				body: [
					"Tracking stats are recorded for every game and kept for retired players' whole careers: play types (pick-and-roll ball handler and roll man, isolation, post-up, spot-up, cut, off screens, handoff, transition, putback) with points per possession, defended FG% and rim protection, contests, on/off net rating, five-man lineups, assisted vs. unassisted makes by zone, catch-and-shoot vs. pull-up threes and clutch stats.",
				],
				how: [
					"Shown on Player Stats (Play Types, Shooting Splits, Tracking Defense, Defensive Play Types, Hustle, On/Off, Clutch), the player page and the Lineups page. Recording never changes a game result.",
					"Defense: a shot counts for the player guarding the shooter, blocked or not (blocks are split into on-ball and help blocks). Tracking Defense adds the expected FG% of the shots he guarded (shot quality) and his FG% allowed minus it, and rim protection as the help defender. Defensive Play Types shows points allowed per play he guarded by play type and the average usage of his assignments (matchup difficulty). Hustle has deflections, charges drawn and loose balls recovered.",
					"The player page lists the players he guarded most (Defensive matchups); a box score's Defense button shows each player's assignment, defended shots, points allowed, blocks, charges and deflections; the Records Book has single-season tracking records (lowest defended FG%, charges, deflections).",
					"Past seasons keep a small headline record when a retired player's tracking is folded into his career, so old seasons' tracking leaderboards still list him.",
				],
			},
			{
				title: "Realistic schedule and marquee games",
				where: "Schedule, Daily Schedule, box scores",
				toggle: CORE,
				body: [
					"The season is spread over about 2 calendar days per game (82 games in about 172 days) instead of nearly every day, with an All-Star break, about 14 back-to-backs per team and never 3 days in a row. Holiday slates, national TV games and spaced-out rivalry games are marked on the schedule.",
				],
				how: [
					"Holiday slates: an opening night doubleheader with the defending champion, a Christmas slate of 5 games with the best and most hyped teams and rivals, and an MLK Day slate. National TV: 2–4 games a week from the best matchups. Each gets a badge on the schedule and a line under the box score's attendance.",
					"Daily things (injury healing, free agent asking prices, AI signings and trades, rumors) keep their pace per season.",
				],
				caveats: [
					'Takes effect with the next regular season. Not used with "Group schedule into series" or in college mode.',
				],
			},
			{
				title: "All-Star weekend",
				where: "All-Star → Weekend; Settings → All-Star",
				toggle:
					"All-Star Vote, Rising Stars Game, Skills Challenge — on for new and existing leagues; Team Assignment adds a Tournament option",
				body: [
					"A fan vote, a Rising Stars game, a Skills Challenge and an optional All-Star tournament, covered in the newspaper and news.",
				],
				how: [
					"The vote: fans, players and media rank the candidates (40% of their team's games played) on their own weights, with seeded noise. Rising Stars: first-year vs. second-year players. Skills challenge: a timed course of dribbling, passing and shooting stations. Tournament: four teams snake-drafted from the All-Stars, games to a target score.",
					"Dunk contest invitations favor above-the-rim talent (and the Posterizer and Pogo Stick badges), three-point contest invitations catch-and-shoot shooters. The All-Star Game itself is faster and looser.",
				],
			},
			{
				title: "All-Star selection and extras",
				where:
					"All-Star → Weekend (snubs, storylines, the vote), All-Star Ballot (command palette), All-Star History; Settings → All-Star",
				toggle:
					"Always with the All-Star Vote: ballot returns, snubs, the starter floor, healthy-by-game-day. New settings: All-Star Vote Format (fans), Coaches Reward Winning (0.1), All-Star Career Effects, Legends Game, 3pt Money-Ball Rack and Dunk Contest Judges (on for new leagues, off for existing ones), Rising Stars Format and Skills Challenge Format (classic), Commissioner's Honorary Pick (off), Team Assignment: USA vs World",
				body: [
					"The vote is announced three times before the break (ballot returns with news), and the All-Star page lists the snubs, first-time All-Stars, the oldest and youngest, teams with three All-Stars and how many teams have none.",
					"A player out a game or two when the teams are picked keeps his spot and plays; longer injuries are replaced, and the replacement says whom he replaces.",
				],
				how: [
					"Starters need the players or the media to rank them near the top (the top 10 of a conference ballot), so a fans-only favorite goes to the coaches instead. The coaches pick the reserves by the players' and media's views plus the team's record; a court minimum gives way when a clearly better player is left at the other court.",
					"Fan vote totals depend on the conference's markets and the leader's buzz, so the two leaders no longer tie at 4,000,000.",
					"Dunk contest: invitations weigh the dunk rating itself, and stars usually decline (the defending champion usually defends). With judges, five cards of 6-10; a dunk someone already did loses points. Three-point contest: 60% of the field by shooting, the stats spots need 36%; with the money-ball rack each shooter picks a rack of 2-point balls and shoots two 3-point starry balls (40 max).",
					"Career effects: an All-Star selection in the last 3 seasons adds up to 8% to contract asks and up to 5% to the AI's trade value, a player is happier when picked and unhappier when snubbed, and each All-Star gives his team a little hype.",
					"Legends game: retired greats (Hall of Famers and decorated recent retirees, 55 or younger) play a short text-only game the night before. Rising Stars tournament: four teams of first- to third-year players, semifinals to 40 and a final to 25. Skills teams: Team Guards, Team Bigs and Team Rookies.",
				],
				tips: [
					"Captains draft (Team Assignment: Draft): with the vote on, the top fan vote-getters are the captains, and the All-Star Teams page lists the draft order.",
					"The Hall of Fame ballot shows career All-Star selections, team history pages show All-Stars per season, and All-Star History has most-selections and most-consecutive leaderboards.",
				],
			},
			{
				title: "Game rule options",
				toggle: `${sw("Custom Shot Clock", "off", "off", "Shot Clock Length 24")}; ${sw("One-and-One Bonus", "off", "off", "Team Fouls Until One-and-One 7")}; both on in college leagues`,
				body: [
					"Any league can use a different shot clock length (it resets to 10 seconds less than the full clock after an offensive rebound) or the college one-and-one free throw bonus (the second free throw only if the first is made, before the two-shot bonus).",
				],
			},
		],
	},
	{
		id: "players",
		title: "Players: ratings, traits, archetypes, badges",
		entries: [
			{
				title: "Expanded ratings",
				where: "Ratings tables, player pages, Customize Player",
				toggle: CORE,
				body: [
					"Three more ratings: Wingspan (Wng), Perimeter Defense (PDf) and Interior Defense (IDf). The two defense ratings replace Defensive IQ in the game sim (Defensive IQ stays as their average).",
				],
				how: [
					"Length helps blocks, steals, rebounds, contesting shots and finishing over defenders; perimeter defense guards ball handlers and shooters; interior defense protects the rim. Wingspan is fixed when a player is generated, around his height (a long-armed 6'6\" wing plays bigger than his height).",
					"League averages stay the same; an older league gets the new ratings derived from each player's current ratings.",
				],
			},
			{
				title: "Sub-ratings",
				where:
					"Player page (Show sub-ratings, or ▸ next to a rating); ratings tables; Compare Players",
				toggle: CORE,
				body: [
					"Ten base ratings are each the weighted average of 2–4 sub-ratings (25 in all), so two players with the same three-point rating can shoot very differently. The game sim reads the sub-ratings where they are more specific than the rating.",
				],
				how: [
					"Examples: three-point shooting splits into Range, Catch & Shoot 3 and Off-Dribble 3; mid-range into Pull-Up and Spot-Up; defense into Shot Blocking, Steals, Interior D and Perimeter D; dunks/layups into Contact Finishing and Finesse; passing into Vision and Pass Accuracy.",
					"In the sim: catch-and-shoot vs. off-the-dribble by whether the shot was assisted, range for how often and how well he shoots threes, post moves for post-ups, contact finishing for and-ones, handle and ball security for turnovers, vision for assists, straight-line speed for fast breaks.",
					"New players get a shape: a signature skill, a weakness, a build and a style from their background. About one in eight is lopsided (one or two sub-ratings 15–25 away from their rating). A player's role grows his sub-ratings (a spot-up shooter's catch-and-shoot, a primary ball handler's pull-ups), and they age differently (shot blocking and leaping fade earlier, range and IQ skills hold longer).",
				],
				examples: [
					{
						title: "Two 60 three-point shooters",
						text: [
							"Player A: Range 66, Catch & Shoot 3 70, Off-Dribble 3 44 — deadly spotting up next to a creator, a poor pull-up shooter. Player B: Range 58, Catch & Shoot 3 56, Off-Dribble 3 66 — makes his own threes but is no better than average off a pass. Both show about 60 in the base rating; in games A thrives as a fourth option, B as a ball handler.",
						],
					},
				],
				tips: [
					"Editing a sub-rating in Customize Player recomputes its base rating.",
				],
			},
			{
				title: "Sim-calibrated ovr",
				toggle: CORE,
				body: [
					"Ovr weighs every rating by how much it actually helps a team win in this sim, instead of the old formula that overrated basketball IQ, strength and endurance and underrated height, speed, ball handling and three-point shooting.",
					"Re-measured on the whole current game sim (spacing, shot creation, matchups, play types...): three-point and catch-and-shoot shooting count much more than before, height, free throws, ball security and dribbling less; shooters gain 2–4 ovr, non-shooting athletes lose a little.",
				],
				how: [
					"The league's ovr scale stays the same; bigs gain a little and small guards lose a little. Player value leans a little less on PER. An older league's ovr (and pot, by the same amount) was recomputed once when it was converted, and again once on load after the re-fit.",
				],
			},
			{
				title: "Player traits",
				where:
					"Player page Traits line and Traits sub-page; Draft Scouting; Advanced Player Search; Customize Player",
				toggle: CORE,
				body: [
					"Twenty-three 0–100 traits in four groups that affect the sim, development, mood and the locker room: Mental (clutch, late-game IQ, big-game, competitiveness, consistency, shot discipline, foul discipline, handle under pressure), Personality (leadership, ego, temper, work ethic, veteran savvy, loyalty, role acceptance, money vs. winning), Physical (durability, recovery, motor) and Playstyle (off-ball movement, screening, hustle, defensive versatility).",
				],
				how: [
					"50 is exactly neutral. Levels: Elite 80+, Strong 65–79, Average 36–64, Weak 21–35, Poor 20 and below; each reading has a For him line with what the trait does to him in numbers. Trait badges in player tables mark the notable ones (70+ or 30 and below).",
					"Many traits come partly from ratings (clutch from IQ and shooting, recovery from endurance) plus a bigger random part, so a trait is mostly personality and the ratings only tilt it (durability only reads size: strength and endurance already lower the injury rate by themselves); personality traits (work ethic, big-game, ego, temper, loyalty, role acceptance, money vs. winning) are pure personality. All drift slowly: clutch, late-game IQ, leadership and the disciplines grow with experience; durability, recovery and motor fade with age; temper calms after 27.",
					"Work ethic changes yearly development (more for players 24 and under) and softens bad-roll drops; big-game changes makes and turnovers in every playoff game; ego feeds the locker room mood of every teammate (weighted by how important he is, so a diva star hurts far more than a diva 15th man); loyalty lowers his asking price to stay; role acceptance softens the playing-time mood penalty; money vs. winning pulls him toward contenders or the biggest offer.",
					"A secret aging curve (early bloomer 20%, late bloomer 20%, ages gracefully 15%, normal 45%) is hidden everywhere until the player retires.",
					'Visible vs. hidden: visible traits (shot discipline, off-ball, screens, hustle, foul discipline, handle, veteran savvy, temper, motor, defensive versatility) are exact from a player\'s rookie season; hidden ones (clutch, competitiveness, consistency, durability, late-game IQ, leadership, big-game, work ethic, ego...) are shown as scout ranges ("Scouts think he...", or "Unknown: the scouts can\'t read this yet") until known, at the latest after about 3 pro seasons.',
				],
				examples: [
					{
						title: "Reading a veteran guard's Traits page",
						text: [
							'Clutch 73 · Strong: "Rises in the final minutes of close games. For him: clutch time FG +2.3 pts, FT +2.9 pts, turnovers −9%." Give him the ball late.',
							'Big-game 40 · Average: "every playoff game FG −0.6 pts, FT −0.6 pts, turnovers +3%" — a little worse in the playoffs, not enough to bench him.',
							"Leadership 77 · Strong: team chemistry contribution +0.68 (of −1 to +1). Ego 40: each teammate's mood −0.15 and a +15% chance he asks for a trade when unhappy — keep him winning.",
							"Temper 63: technical fouls −20%, flagrants −16%, and a little more composure in clutch time.",
						],
					},
				],
				tips: [
					"Trait badges (Clutch, Leader, Gym rat, Big-game player, Team-first, Cool head, Injury prone...) appear above the Traits page and in player tables, so you can spot them without opening the page.",
					"Draft Scouting and Advanced Player Search can filter and sort by traits; a hidden trait reads as a range for prospects.",
				],
				images: [
					img(
						"player-traits",
						560,
						"Traits page with Mental and Personality groups, each trait with a bar, level and For him line",
						"The Traits page: each trait's reading, its level and what it does for him.",
					),
				],
			},
			{
				title: "Archetypes",
				where:
					"Player page Archetype line; Player Ratings → Archetypes tab; Draft Scouting; Roster; Free Agents / Trading Block / Trade",
				toggle: sw(
					"Archetypes",
					"on",
					"on",
					"option: Archetype Label Source — game's archetype (default), 2K labels when known, or both",
				),
				body: [
					'Every player gets a build name (about 200 archetypes, mostly NBA 2K style names) describing how he plays, with a one-line description, a tier and a short "why". A "Fills a need" badge and filter shows players who fit holes in your roster, and the roster shows lineup-fit hints.',
				],
				how: [
					"Each skill (shooting, creation, finishing, playmaking, rebounding, perimeter and interior defense...) is read only from skill ratings (perimeter D from perimeter D and its sub-rating, rim protection from blocks and interior D, finishing from dunking, contact and finesse) against the league's rotation players (the 10 best on each roster) and his position group, averaged. Speed, lateral quickness, leaping, strength, length and size are tools: they add a word at most and never make a skill.",
					'Every player is named by his best skill, at its tier: Elite (85+, top 5%: "Sniper"), Great (72+, top 15%: "Sharpshooter", "Stretch Big"), Good (top 30%), Role (top 55%: the plain noun, "Shooter") or Raw (below; "Raw" in front for a player 23 and under, and the label is tentative). No player is named by his position alone. The sub-ratings choose the kind of noun at every tier when one leads another by 6+ ("Spot-Up Shooter", "Pull-Up Artist", "Elbow Shooter", "Shifty Ball Handler", "Shot Blocker", "Post Defender", "Boxout Big"). Two strong skills get a pair name ("3 & D Wing", "Pull-Up Playmaker"), a star a compound name or a star name ("Offensive Engine", "Do-It-All Wing", "Do-It-All Big"). A name says his best skills in order: never a lesser skill while a clearly better one goes unnamed. A catalog name he qualifies for ("Limitless Sniper", "Complete Shooter", "Table Setter", "Board Eater") comes first unless a 2-Way name wins; generic names ("Swiss-Army-Knife", "Jack-Of-All-Trades") only for real generalists; "Rebounder" only when rebounding is his best skill.',
					'Every word keeps its promise, on the rating it names, and is re-tested every season (a kept label too): finishing words need finishing (dunking, contact, finesse) 60+ in the top 35% and dunk words dunking itself, handle words a Role-tier handle ("Ball Handler" a top-30% one), steals words ("Ball Hawk") Steals 65+, defensive words on a guard or wing perimeter D 60+, words that say he moves ("Switch", "Roaming", "Stopper", "Ball Hawk", "Cutter") lateral quickness or speed in the top 60%, scorer words ("Iso", "Bucket Getter") a top-30% handle and shot creation, rim words top-30% interior D or blocks (never on a guard), stopper words a perimeter D rating above the middle, "Point-of-Attack" and "Wing Stopper" top-40% lateral quickness (else "Positional Defender"), "Downhill", "Cutter", "Roll", "Lob" and "Relocation" speed or leaping in the top half, athletic words ("Jet", "High-Flying", "Bruising") 80+ and the top 8%, trait words 75+ in a trait you can see, and an elite word the elite tier of the skill it names ("Sniper" needs an elite 3PT). "2-Way" needs perimeter D (guards, wings) or rim protection (bigs) in the top 12% with 65+ and a perimeter D (bigs interior D) rating of 70+, an offensive skill in the top 12% and an ovr above the league\'s 60th percentile. Veterans 31+ whose speed and leaping are gone get the age words: "Old-School" post scorers, "Crafty" finishers, "Positional" defenders; veteran savvy 65+ with offensive IQ 70+ adds "Veteran".',
					"Hover the label for the evidence behind each word (for example \"Pull-Up: OTD 3 96, Pull-Up 92, 3PT 88 (97th pct)\"), read from the ratings your scouts show you; a pair name shows the lines of both its skills, and a big's 2-Way cites blocks and interior D. A label is tentative (greyed) when his best skill is Raw or his two best skills are within 3 points of each other. The evidence is saved with a Doesn't fit? answer. A contradiction check runs every preseason and logs any label that contradicts its ratings.",
					"The tier after the label (Star, Starter, Rotation...) comes from his ovr as your scouts see it. Labels are saved each preseason and stick only while the skill they lead with is still one of his two best and every word still holds, so they don't flicker but drop a word the season it stops being true. Prospects' archetypes come from scouted ratings.",
					"Roster composition: guards, wings, forwards and bigs counts with balance warnings; Fills a need marks players elsewhere who fix one of them.",
				],
				examples: [
					{
						title: '"2-Way Off-Bounce Shotmaker (Star)"',
						text: [
							"A 30-year-old 6'8\" guard. 2-Way: his perimeter defense (65+) and his best offensive skill are both in the league's top 12%, and his ovr is above the league's 60th percentile. Off-Bounce Shotmaker: a jumper is among his top skills and he makes it off the dribble. (Star): his ovr as your scouts see it is in the star band. Next season the label stays unless one of those rules stops holding.",
						],
					},
					{
						title: "Labels with their one-liners",
						text: [
							'Power Finisher: "Finishes at the rim through contact" — named for his finishing, his contact sub-rating leading his finesse. Iso Rim Protector: "Protects the rim" with above-average interior defense — named for his shot creation and rim protection. Energy Wing: "A high-motor wing who rebounds and flies around" — strong athleticism, and a hustle trait of 55+ behind the word Energy.',
						],
					},
				],
				steps: [
					"Disagree with a label? Click Doesn't fit? next to it on the player page, or answer the Check labels questions on the Archetypes tab (Fits / Doesn't fit / Not sure). Your answers stay in your browser and teach the reader how you see players.",
				],
				images: [
					img(
						"archetypes",
						520,
						"Archetypes tab with position group counts and the Check labels panel",
						"Archetypes tab: the league's mix by position group and Check labels.",
					),
				],
			},
			{
				title: "2K Badges",
				where:
					"Player tables (next to a name); player page Badges; Player Ratings → Skill Badges",
				toggle: `Badges always shown. ${sw("2K Badge Effects in Sim", "on", "off")}`,
				body: [
					"86 NBA 2K-style badges in 7 categories (Finishing, Shooting, Playmaking, Defense, Rebounding, Physicals, Mental) with Bronze, Silver, Gold, Hall of Fame and Legend tiers; each player shows at most 6. Click a badge for its description, what it does in games at that tier, and the score needed. With 2K Badge Effects in Sim on, every badge has a small in-game effect (bigger at higher tiers, balanced so league averages stay the same).",
				],
				how: [
					"Each badge has a score from the ratings, sub-ratings and known traits that drive it, and some have minimum gates (Catch & Shoot needs a three-point rating of 50+). Tiers are league-relative: Bronze from the 85th percentile of rotation players, Silver 93rd, Gold 97.5th, Hall of Fame 99.3rd, Legend 99.9th, recomputed every preseason.",
					"Badge points (Bronze 1 ... Legend 5) are capped by ovr: 16 at 70+, 8–14 for 60–69, 3–7 for 50–59, 1–3 below, so role players can't carry a wall of Golds. Then the best 6 are kept (within a tier, the ones he is furthest into).",
					"In the sim (effects scaled Bronze 0.3, Silver 0.55, Gold 0.8, Hall of Fame 1, Legend 1.15): at Hall of Fame, Catch & Shoot adds 1.2 points of make probability on assisted threes, Deadeye 1.0 on self-created threes, Post Control 2.2 on post-ups, Putback Boss 3.0 on putbacks; on defense Clamps takes 2.0 off his man's jumpers and Rim Protector 1.6 off shots at the rim. A shot's total is capped at ±4.5 points (Clutch Gene, +1.0 in clutch time, is inside the cap), and badges plus player traits together at ±8 points. League averages stay the same.",
					"The newest 18 each cover a situation the sim models that no other badge did: Roll Finisher (assisted finishes at the rim, the roll and the lob), Backdoor Cutter (cuts, with Shot Zones), Post Spin Technician (shooting fouls drawn on post-ups), Mismatch Expert (post-ups on a smaller man and drives past a slower one, with Matchup Defense), Body Control (fewer charges), Difficult Shots (heavily contested shots), Trailer (threes in transition), Rip Through (shooting fouls drawn on jumpers), Handoff Hub (the handoff or re-screen into a teammate's own shot), Gravity (his teammates' drives and post-ups), Clutch Stopper (his man in the clutch), Chase-Down Artist (blocks in transition), Menace (turnovers forced), Verticality (fewer shooting fouls at the rim), Transition Stopper (fewer fast breaks against), Loose Ball Hound (blocked balls recovered), Iron Man (fewer injuries in games) and Ice Water (free throws in the clutch).",
					"Hidden traits only feed a badge once your scouts know them exactly, so badges never leak them.",
				],
				examples: [
					{
						title: "Reading a tier",
						text: [
							"Acrobat (Finishing): cutoffs this season 59.4 / 63.1 / 68 / 71.3 / 78.1 for Bronze / Silver / Gold / Hall of Fame / Legend. A slasher with an Acrobat score of 69 holds Gold; at Gold (0.8 of the Hall of Fame effect) he gets about +1.1 points of make probability at the rim (1.4 × 0.8).",
						],
					},
				],
				tips: [
					"The Skill Badges tab filters by category and lists each badge's holders by tier; click All 16 holders to see everyone.",
				],
				images: [
					img(
						"badges",
						520,
						"Skill Badges tab: category filter and Acrobat and Posterizer with drivers, cutoffs and holders",
						"Skill Badges: each badge's drivers, gates, this season's cutoffs and holders.",
					),
				],
			},
			{
				title: "Improved positions",
				toggle: CORE,
				body: [
					"Positions (PG, G, SG, GF, SF, F, PF, FC, C) are decided by size first, then role, using length (height plus part of the wingspan gap, nudged by build) and playmaking, so strong guards stay guards and tall playmakers become forwards rather than centers.",
				],
				how: [
					"Among guards, PG, G and SG follow who sets up the others, not who has the ball most: his assists beyond what his own usage brings (passing and handle against his scoring tools before he has minutes). A lead playmaker is a PG, a high-usage scorer who is not the one running the offense an SG, and a guard in between a G.",
					"A player keeps his position unless his ratings clearly move him to another one; positions change only when players develop (preseason) or are created, and a player who has outgrown his size band moves. Height gates on his listed height: a 6'6\"-6'7\" guard must be a real playmaker, a 6'8\"+ guard an elite one, a 7'0\"+ wing needs playmaking (else he is a big), under 6'7\" is never a big and 7'0\" or taller never a guard; wingspan moves length by at most half an inch.",
					"Real players (real-players leagues and real draft classes) keep their listed NBA position for their whole careers; this model places generated players.",
				],
			},
			{
				title: "Prospect variety and generation presets",
				where: "New League screen; League Settings",
				toggle: `Prospect variety always on; ${sw("Generation Presets", "on", "on", "Generation Preset: Balanced, Guard-heavy, Big-man, Shooting or Athletic era")}`,
				body: [
					"Newly generated players have more varied builds, draft classes go through talent cycles and deep or thin eras, and a preset can tilt new players toward an era's style while keeping overall talent the same.",
				],
				how: [
					"A preset changes which player types are drawn within each height band and shifts their ratings toward that era's style, with each player's overall kept the same. Real players are never changed; existing players keep their ratings.",
				],
			},
			{
				title: "Aging and development",
				where: "Player page (hover a season's ovr for the breakdown)",
				toggle: CORE,
				body: [
					"Every rating has its own aging curve, career wear and tear matters, young players' development depends partly on playing time, and the player page explains why each season's ovr changed.",
				],
				how: [
					"Realistic aging: players still improve a little from 23 to 25, basketball IQ and free throws keep improving into the late 20s, shooting, handling and passing keep improving until 28 (so ovr peaks at 26-27), shooting holds to about 30, speed and jumping fade a little from 26 and faster after 30 (a little faster for big men), strength holds until about 27.",
					"Career aging: heavy career and playoff minutes bring the decline sooner; major injuries (torn ACL, Achilles, knee, leg) take some speed, jumping and endurance, about 40% of which comes back over the next two seasons (unless he's never the same); high flyers and slashers decline faster after 30 while shooters, passers and post players age gracefully. Retirement depends on role, minutes, contract, a recent title and milestones, so more useful veterans last into their late 30s, often on minimum deals with contenders.",
					"Retirement timing: veterans mostly retire when their contract runs out (at the end of the season, or after free agency if nobody signs them) rather than being cut and sitting out a season. A healthy player rarely walks away from real money left on his contract (at most a 4% chance in a season unless he's hurt or 38+). Players 30+ who will still be out at the start of next season and have lost 8+ ovr from their peak may take a medical retirement. Young free agents nobody signs for two seasons (three if they might still become rotation players) leave to play overseas instead of waiting until 26, and unsigned free agents 39+ who can't play anymore retire right away.",
					"On top: the coaching staff's development rating, the player's work ethic and secret aging curve, his playing time and the staff's development plan.",
					"Potential shows a range for players 22 and under (the middle half of the outcomes; pot is its top end), scouts may flag a young player as a possible late bloomer (a hunch, more reliable with better scouting), and the Development Report (Players menu search, or More from Player Ratings) shows the season's development and its parts by team and by age.",
				],
				examples: [
					{
						title: "The ovr breakdown",
						text: [
							'Hover a season\'s ovr in the Ratings table: "Ovr change +2.3: Age and development +1.8, Coaching +0.3, Work ethic and aging curve +0.4, Playing time +0.2, Injuries −0.4". The parts always add up to the change; here a good staff and a gym-rat work ethic added 0.7 on top of his natural growth, and an injury took a little back.',
						],
					},
				],
				tips: [
					"Give your young players minutes: development depends partly on playing time, and a rebuilding coach with a development lean will do it for you.",
				],
			},
			{
				title: "Faces",
				where:
					"Everywhere faces appear; player page Then and Now; Tools → Face Style Gallery",
				toggle: `${CORE} (New Face Styles option: Expressions off; Face Aging options: Face Aging Speed normal, Allow Hair Loss on, Allow Graying on, Age Retired Players off, Style Events on)`,
				body: [
					"Many new hairstyles, beards and face parts, chosen to fit age, hair texture (by skin and country, never certain) and era. Faces vary in head shape, cheekbones and jaw, eye spacing, ears, neck and shoulders, with freckles, moles and other skin details; relatives look alike and twins are identical apart from their hair. Faces age every preseason (beards grow in from the late 20s, hairlines recede, hair greys at the temples or salt and pepper, lines, eye bags, spots, jowls, weight), players change styles over their careers, and the player page shows Then and Now.",
				],
				how: [
					"Style events: now and then a player changes his hairstyle or beard, adopts or drops a headband, wears goggles after an eye injury and glasses after retirement. Teammates may copy a star's look after a title, and no more than two teammates share a style. Some players grow a playoff beard and shave it once the run is over. A player out with a nose injury wears a bandage; a facial cut can leave a scar.",
					"Expressions (off by default): the player page shows a grimace while he's hurt and a smile after an award or a winning streak. Drawn only, never saved.",
					"Faces edited in Customize Player stay as they are unless that player's Allow aging box is ticked. Everything is seeded, so it never changes a game result.",
				],
			},
			{
				title: "Names",
				toggle: `${CORE} (Hyphenated Last Name Rate 1%)`,
				body: [
					"More varied and modern names, new countries, and occasional hyphenated last names (two common surnames, like Smith-Jones, for about 1% of new American players). Player nicknames were removed.",
				],
			},
			{
				title: "Player pages",
				where: "Any player page",
				body: [
					"New on the player page: the Archetype line, badges, Hall of Fame Watch, Wrapped and Storylines buttons, a Contract & Mood panel, college/overseas rows, an Earlier honors box, Rankings, Shot Locations and Feats, and Scouting, Traits and College/Overseas entries in the player dropdown.",
				],
				images: [
					img(
						"player-header",
						330,
						"Top of a player page with the Archetype line, Doesn't fit? button, ratings and badges",
						"Player page header: archetype with tier, badges and the new buttons.",
					),
				],
			},
		],
	},
	{
		id: "contracts",
		title: "Contracts, mood & trades",
		intro: "These work in every sport.",
		entries: [
			{
				title: "Contract options and guarantees",
				where: "Negotiation window; player page Contract & Mood panel",
				toggle: CORE,
				body: [
					"Contracts of 2+ years can carry a player option or a team option on the final season, and a partial guarantee after year 1 (100/75/50/0%), which lowers what a team owes if it releases the player.",
				],
				how: [
					"Pricing: a player option makes the contract 5% cheaper (he holds the choice), a team option 10% pricier (you do). A partial guarantee costs 10% × the part not guaranteed for each season after the first, so a 0% guarantee is the most expensive per year.",
					"Decisions happen at the start of the re-signing phase: players pick up or decline their options from mood and market value; teams decide on team options.",
				],
				examples: [
					{
						title: "Pricing a 3-year deal",
						text: [
							"A player asking $20M a year for 3 years. With a team option on year 3, it's about $22M a year, but you can walk away after two seasons. With a player option instead, about $19M a year, and he'll opt out if his value has jumped. With 50% guaranteed after year 1, cutting him after one season leaves only half of the last two years on your books.",
						],
					},
				],
				tips: [
					"Team options are worth the premium on older players and injury-prone ones; player options are a cheap way to land a free agent who wants flexibility.",
				],
			},
			{
				title: "In-season extensions",
				where: "Player page → Negotiate extension",
				toggle: CORE,
				body: [
					"Players in the last 2 seasons of their contracts can be extended in the preseason and regular season instead of waiting for re-signing. The new seasons are added after the current ones, so this season's payroll doesn't change.",
				],
				how: [
					"Willingness comes from mood, like re-signing. AI teams extend some good players in their final season, but not into the luxury tax.",
				],
			},
			{
				title: "Mood, Contract & Mood panel",
				where: "Player page → Contract & Mood panel",
				body: [
					"A panel on every player page with his contract seasons (guaranteed amounts, options, release cost), his mood and willingness to re-sign, and a What would make him re-sign? table.",
				],
				how: [
					"Mood traits come from the player's personality (loyalty, money vs. winning, role acceptance, ego), the locker room is weighted by each player's importance (worst egos named), and with Player–Coach Relationships his bond with the head coach counts.",
					"The What would make him re-sign? table projects his mood and willingness under scenarios: right now, the team wins a lot, after a deep playoff run, a bigger role, no more trading away teammates, and all of the above.",
					"Mood history is recorded at the trade deadline, the end of the regular season and after the playoffs.",
				],
				examples: [
					{
						title: "A star's re-sign table",
						text: [
							"Right now: mood +1, 77% willing. Team wins a lot (contender): +2.6, 91% (+14). After a deep playoff run: +6, over 99% (+22). Bigger role: +2.3, 89%. All of the above: +7.3, over 99%. Winning is the lever here, not minutes.",
						],
					},
				],
				images: [
					img(
						"contract-mood",
						520,
						"Contract & Mood panel with contract seasons and the What would make him re-sign? table",
						"Contract & Mood: guaranteed seasons and the re-sign scenarios.",
					),
				],
			},
			{
				title: "Trade requests and holdouts",
				where: "Player pages; Trading Block; before the regular season",
				toggle: `${sw("Trade Requests", "on", "off")}; ${sw("Holdouts", "on", "off", "Holdout Frequency 1")}`,
				body: [
					"Very unhappy good players can publicly ask to be traded, and players who think they're underpaid may hold out before the season.",
				],
				how: [
					"Trade requests: very unhappy stars (top 15% by value) are checked about weekly in the regular season. A request is news, AI teams value him 15% lower when trading for him, and the trading block shows a Trade request badge. It ends when he's traded, extended, or happy again. Low role acceptance and low loyalty make requests more likely.",
					"Holdouts: unhappy players paid well under market value with 2+ seasons left may hold out before the regular season, missing a few games. An extension or a trade ends it early. Holdout Frequency scales how often (0 = never).",
				],
				tips: [
					"A player near the trade-request line shows it in his mood; a bigger role or a winning stretch is cheaper than losing 15% of his trade value.",
				],
			},
			{
				title: "Salary cap exceptions",
				where: "Free agency; Free Agents; negotiation; Team Finances",
				toggle: `${CORE} (options: Repeater Luxury Tax off, Stretch Provision off)`,
				body: [
					"With a soft cap, over-the-cap teams can sign free agents with NBA-style exceptions instead of only minimum contracts. They are used automatically when a signing only fits that way, by AI teams too.",
				],
				how: [
					"Mid-level exception: 9.1% of the cap, up to 4 years (a taxpayer mid-level of 3.7% for 2 years near the luxury tax). Bi-annual: 3.3%, 2 years, every other season. Room exception: 5.7%, 3 years, for teams that used cap space. Disabled player exception: half an injured player's salary when he's out for the season before the halfway mark.",
					"Re-signings (Bird rights), minimum contracts and extensions never need one. Exceptions reset when free agency starts.",
					"Repeater Luxury Tax: a team that paid the tax in 3 of the previous 4 seasons pays 2.5 per dollar over instead of 1.5. Stretch Provision: when releasing a player, spread what's owed after this season over twice the remaining seasons plus one.",
				],
				steps: [
					"On Free Agents, the line under your cap space lists the exceptions you have left; Sign buttons count the biggest one like cap space.",
					'In the negotiation window, a contract row that would use an exception says so ("Uses your mid-level exception"); rows that don\'t fit say why ("only allows up to 4 years").',
					"If a free agent wants 5 years and only the 4-year mid-level fits, the button reads Sign 4y.",
				],
			},
			{
				title: "Realistic free agency",
				where:
					"Free agency; Free Agents; negotiation window; Players → Free Agent Offers",
				toggle: sw(
					"Realistic Free Agency",
					"on",
					"off",
					"options Cap Holds & Bird Rights, Restricted Free Agency, Tiered Max & Supermax, Two-Way Contracts (3 spots, 50 games), Buyout Market, Agent Personalities, Competing Offers, all on",
				),
				body: [
					"Free agency works like the NBA's: AI teams make offers every day and each free agent picks the best one by money and by how he feels about the team. Stars get paid (over-the-cap teams bid with Bird rights and exceptions), AI teams keep most of their own stars, contracts get shorter with age, and waiting out free agency no longer turns good players into minimum bargains.",
				],
				how: [
					"Offers: an AI team offers his mood price for that team (the same price you'd pay), up to its cap space or its biggest exception. He takes the best offer once it's close enough to his ask; how close depends on his agent and his days on the market. AI teams can sign more than one player a day.",
					"Asking prices: the league's 10 best players ask for their max, the next 20 close to it. A good player priced out of the market holds at least the mid-level (in free agency) or room exception (in the season). Willingness stops rising after 12 days unsigned.",
					"Contract length: at most 4 years at 30-31, 3 at 32-33, 2 at 34-35, 1 at 36+.",
					"Cap holds and Bird rights: your unsigned players count against your cap through re-signing and free agency (150% of his old salary with Full Bird rights, 130% Early Bird, 120% Non-Bird, 250% off a rookie deal) until you re-sign or renounce them. Over the cap you can pay a Full Bird player up to his max, Early Bird 175% of his old salary, Non-Bird 120%. Bird rights come from 3 (Full) or 2 (Early) seasons with your team; trades keep them.",
					"Restricted free agency: a player coming off his rookie deal gets a qualifying offer. Another team's offer he accepts is an offer sheet: you have 2 days to match it on Free Agent Offers; AI teams match for their good players. Signing another team's restricted free agent can be matched too. Unsigned at the end of free agency, he takes the qualifying offer for a season.",
					"Tiered max: 75% of the league max with 0-6 seasons, 90% with 7-9, 100% with 10+. All-League, MVP or DPOY honors move a player up a tier when re-signing or extending with his own team (supermax).",
					"Two-way contracts: up to 3 young players (25 or younger, 3 seasons or fewer) at half the minimum, off the cap and the roster limit, 50 regular season games, no playoffs. They dress only when the team has fewer than 10 healthy standard-contract players. Sign with the Two-way button on Free Agents, convert on the Cap Sheet.",
					"Buyouts: after the trade deadline rebuilding AI teams buy out veterans (who give back 15% of what's left), and only contenders bid for them.",
					"Agents: hard-liners ask more and wait for more offers, quick closers take the first fair offer.",
				],
				steps: [
					"In the negotiation window, read his market value, agent, max, Bird rights and any competing offers: to sign him you must beat the best one.",
					"On Players → Free Agent Offers, match or let go offer sheets for your restricted free agents, renounce players you won't re-sign (frees their cap hold), and watch the market's offers.",
				],
				tips: [
					"Renounce players you won't keep before free agency: their cap holds eat your space.",
					"A free agent who just got a big offer elsewhere won't take less from you; one who's been unsigned for weeks with no offers is your bargain.",
				],
			},
			{
				title: "Cap Sheet",
				where: "Team → Cap Sheet",
				toggle: sw("Cap Sheet", "on", "on"),
				body: [
					"Five seasons of a team's salary commitments in one table: every contract with options, guarantees, extensions and exceptions, dead money from released players, cap holds, and the totals against the cap, the luxury tax and the aprons.",
				],
				how: [
					"Marks: R rookie deal, 2W two-way, QO qualifying offer, Ext extended, Exc signed with an exception, Str stretched; PO/TO on an option season, G on a partly guaranteed season (hover for the guaranteed amount).",
					"Totals are green under the cap, yellow over the luxury tax and red over the second apron. Exceptions left and used this league year are listed below the table.",
				],
				steps: [
					"Pick a what-if for a player (release, release and stretch, decline his team option) to see the payroll change; nothing happens until you do it on the roster page.",
					"Renounce cap holds and convert two-way players from here.",
				],
			},
			{
				title: "Competitive balance, league parity and AI roster balance",
				toggle: `Competitive Balance and AI Roster Balance always on; ${sw("League Parity", "on", "off")}`,
				body: [
					"AI teams avoid paying into the luxury tax for marginal players, bad teams don't lose all their stars, AI rosters stay balanced by position, and AI teams make hardship signings when injuries pile up. Your team is never touched.",
				],
				how: [
					"Competitive Balance: an AI team never uses an exception to sign a free agent into the tax and only re-signs its 2 best players into it.",
					"League Parity: stars on losing teams aren't twice as quick to leave, an AI team in the tax re-signs only its best player into it, and AI-to-AI trades can't make the better team 2+ ovr points better.",
					"AI Roster Balance: at least 2 bigs and 3 guards, no more than about 7 of either; a team down to fewer than 8 healthy players signs a minimum-contract hardship player (up to 2 over the roster maximum).",
				],
			},
			{
				title: "Free agent market",
				where: "Free Agents → Market column",
				body: [
					"The Market column shows how many AI teams are interested in a free agent and the chance he signs elsewhere tomorrow; click it for each team's interest (top target, next in line, fallback) and the most likely team. Free agents with no market come down to the minimum within about 5 days.",
				],
				tips: [
					"A free agent with a high chance of signing elsewhere tomorrow is the one to pay now; one with no market will be cheaper next week.",
				],
			},
			{
				title: "Trade explanations",
				where: "Trade page → Why? under the GM's message",
				toggle: sw("Trade Explanations", "on", "on"),
				body: [
					'When the AI rejects a deal or answers "What would make this deal work?", a Why? link lists how it valued each asset (talent, age, contract, injuries, pick position) and the team terms (strategy, roster fit, payroll), including the AI GM\'s leanings.',
				],
				examples: [
					{
						title: "A rebuilding team's answer",
						text: [
							'Baltimore GM: "Something like this would work if you can figure out how to get it done without breaking the salary cap rules." Why? They give up Dominic Williams (100% of the value): giving up a star, age 28; rebuilding teams care less about veterans (−5%); expiring contract, so salary doesn\'t matter much. Team: "We\'re rebuilding: we want young players, draft picks and cap flexibility."',
						],
					},
				],
				images: [
					img(
						"trade-why",
						760,
						"Trade summary with the salary cap warning and the AI GM's Why? explanation",
						"The trade summary, the cap warning and Why?.",
						265,
					),
				],
			},
			{
				title: "AI trade offers and Trade Market",
				where:
					"Players → Trade Offers (replaces Trade Proposals); Trading Block → Trade Market",
				toggle: `${sw("AI Trade Offers To You", "on", "off", "Frequency 1 offer per 10 games, Expiration 15 days")}; ${sw("Trade Market", "on", "on")}`,
				body: [
					"AI teams send you offers during the season (until the trade deadline) and the offseason, for players on your trading block or any players or picks that fit their needs. The Trade Market shows which players each AI team is willing to move, with an asking-price hint.",
				],
				how: [
					"Each offer card shows the team (record, strategy, cap space), a fairness tag (Roughly fair, ...), when it expires, both sides with contracts and an Analytics projection of next season's ovr range (narrower with a bigger Analytics budget), and the team ovr change. Accept, Negotiate (opens it on the Trade page) or Decline.",
					"Request offers: pick players or picks and ask every AI team what it would give; the best answers show up as offers.",
					"Offers also expire when the phase changes, the AI team loses a player, or a player or pick in the offer moves.",
					"Trade Market availability (0–100) comes from strategy, age, contract and role on the team, with reasons (\"Veteran on a rebuilding team. Contract they'd like to shed\"); the asking price is relative to the team's own next first round pick.",
					"Offers say why the team is calling now when something stands out: an injured regular at his position, no depth there, or the race it's in.",
					"Trading Block offers are only shown when they can actually be accepted (salary cap and roster rules), so you may see fewer of them.",
				],
				images: [
					img(
						"trade-offers",
						700,
						"Trade Offers page with Request offers and an offer card from a rebuilding team",
						"Trade Offers: request offers, then an incoming offer with its terms and projections.",
					),
					img(
						"trade-market",
						420,
						"Trade Market table with each player's availability score and reasons",
						"Trade Market: who AI teams will move, and why.",
					),
				],
			},
			{
				title: "Three-team trades",
				where: "Trade → 3 teams",
				toggle: sw("Three-Team Trades", "on", "on"),
				body: [
					"Build a trade with two other teams and choose where each asset goes. Each AI team must like what it gets (with the same Why? explanations) and the salary cap rules apply to each team's total incoming and outgoing salary.",
				],
			},
			{
				title: "Draft pick protections and swaps",
				where:
					'Trade page: "+ protection/swap" on any pick in the trade summary',
				toggle: CORE,
				body: [
					"Protect first- and second-round picks (top-N, with rolling protections in later years and what happens after) or trade pick swap rights. Conditions show on Draft Picks, in transactions and in the news when they resolve.",
				],
				how: [
					"Top-N protected: if the pick lands in the top N, the team that traded it keeps it. Then next years: the protection for each following year (e.g. 8, 5). After that: the next year's pick conveys unprotected, converts to a 2nd round pick, or is extinguished.",
					"Swap rights: the receiving team may swap its own pick in that draft and round for this one if it's better.",
					"Resolved when the draft order is set (after the lottery); each outcome is news with a notification for your team (on lottery night the notification waits, so it doesn't spoil the reveal, and the recap says how many involve you). The AI values a protected pick by its expected value (the chance of each slot from projected standings and lottery odds), with a discount for waiting.",
					"Protections resolve before swaps: a protected pick that stays with its original team takes any swap right on it along (the right lapses), so a swap can never cost you your own pick for one that is then pulled back.",
					'Second-round protections count within the round: "top 15 protected" on a second-round pick covers picks 31-45 in a 30-team league. They can roll over or be extinguished, not convert to a second-round pick.',
					"If an obligation can't roll over (the next pick was traded away, already carries a protection, or doesn't exist) the news says which. A traded pick lost because its original team folded or the draft lost a round is news for its owner too.",
				],
				examples: [
					{
						title: '"Top 10 protected (then top 8, then unprotected)"',
						text: [
							"2027: lands 7th → protected, stays with the original team, and the obligation rolls to 2028 as top 8 protected. 2028: lands 12th → conveys. Had it landed 5th again, the 2029 pick would convey unprotected.",
						],
					},
				],
				tips: [
					"Adding protection to a pick you send makes the AI value it less; it may ask you to loosen it (drop the last rollover year) in its counter.",
					'Protections on your own picks are priced as if you might tank, since your record decides where they land: a top 3 protection on a pick a few years out costs a real share of its value. The Trade page shows the price next to the protection ("Worth 45% of the unconditional pick to them") as you build it, and Why? shows each pick\'s likely range.',
				],
			},
			{
				title: "Rumors",
				where:
					"Newsroom → Rumors (Transactions tab); dashboard Rumor Mill; newspaper",
				toggle: `${CORE} (option: Rumor Notifications on)`,
				body: [
					"A rumor mill built only from what AI teams are really planning: who is on the block, which teams are calling about whom, salary dumps, unhappy players, extension talks, where free agents are leaning, coaches and GMs on the hot seat, draft targets. Rumors are tracked to see how they turned out.",
				],
				how: [
					"Each rumor has a confidence (long shot, speculative, solid, strong, with a percentage) and a status: open, confirmed or didn't happen. About 3 a week in season, about 10 a week before the trade deadline, several a day early in free agency.",
					"Rumors never change what AI teams do, and contain no ratings or traits. Scouting buzz (with scouting reports) is a separate, clearly labeled category: what rival scouts disagree about, an opinion that isn't graded.",
				],
				examples: [
					{
						title: "Two rumors",
						text: [
							'Open · Extension talks · Solid (51%): "Pier Alberghi is expected to sign an extension with the Cincinnati Riots."',
							'Confirmed · Free agent · Solid (52%): "The Baltimore Crabs and the Vancouver Whalers are the finalists for Desmond Brown." Signed with the Vancouver Whalers.',
						],
					},
				],
				images: [
					img(
						"rumors",
						520,
						"Rumors tab with filters and rumors marked Open, Confirmed and Scouting buzz",
						"Rumors with their confidence and outcome.",
					),
				],
			},
			{
				title: "Need-based AI trades and realistic economy",
				toggle: CORE,
				body: [
					"AI-to-AI trades are driven by team needs (contenders buy veterans before the deadline, rebuilding teams sell them for picks and young players, teams over the tax dump salary into cap space) and must be fair for both teams. The reason is written into the transaction. AI teams also manage cash more realistically.",
				],
				how: [
					"The trade deadline is busy: AI teams make many more trade attempts in the last two weeks, most of them in the last week, so about half of the season's trades come in deadline week.",
					'Stars move now and then: a rebuilding team (or a losing contender at the deadline) shops a star who doesn\'t fit its timeline to a contender, which pays with good players and picks ("Blockbuster: ..."). Expect one or two a season.',
					"AI teams never take on more players than they can keep (no surprise releases and dead money the next day), three-team deals happen all at once or not at all, and an AI team doesn't flip a player it just acquired.",
					"How AI teams value assets: an injury costs the share of his remaining contract he misses (a long injury on a 4-year deal costs much less than on an expiring one); in a 2-for-1, the extra player counts for less and the roster spot has a cost.",
				],
			},
			{
				title: "Trade negotiation and counter-offers",
				where: "Trade page, after a rejected trade",
				toggle: sw("Trade Negotiation", "on", "on"),
				body: [
					"When an AI team turns your trade down, it answers with up to two concrete counter-offers you can load with one click: what it would want added, or what it would give back less of.",
				],
				how: [
					"Each AI general manager has patience (shown under the trade buttons, 2 to 7 depending on his personality). A lowball offer uses some of it, a far-off one more; at 0 he stops taking your calls for 3 days. A point comes back every day, and it resets each phase.",
				],
			},
			{
				title: "Trade restrictions",
				toggle: sw("Trade Restrictions", "on", "off"),
				body: [
					"NBA-style limits on flipping players: a player traded during the season can't be traded again for about 6 games (in the offseason, until the next phase), a team can't reacquire a player it traded away within the past year, and free agents can't be traded for about 27 games after signing (longer for a re-signing with a big raise).",
				],
			},
			{
				title: "Trade deadline day",
				toggle: sw("Trade Deadline Day", "on", "on"),
				body: [
					"When the trade deadline passes, the news feed recaps deadline week: how many trades and players moved, the biggest name, and the winners and sellers by the AI's own trade values.",
				],
			},
			{
				title: "Sign-and-trade",
				where: "Players → Re-sign Players (re-signing phase): Sign & trade",
				toggle: sw("Sign-and-Trade", "on", "on"),
				body: [
					"Re-sign one of your own free agents at his asking price and trade him right away: he goes straight into a trade on the Trade page, with no signing lock.",
				],
				how: [
					"For salary matching in that trade his salary counts as the larger of his old salary and half his new one (base year compensation), noted under the trade summary.",
				],
			},
			{
				title: "Trade exceptions",
				toggle: sw("Trade Exceptions", "on", "off"),
				body: [
					"With a soft cap, a team over the cap that sends out more salary than it takes back in a trade keeps a traded player exception for the difference, good for a year. Later it can take in a player whose salary fits it without matching salaries. AI teams use them too.",
				],
				how: [
					"The trade summary says when a trade uses an exception. Using one takes the player's salary off it and what's left stays until it expires.",
				],
			},
			{
				title: "Untouchables",
				where: "Trade page (red Untouchable badge), Trade Value Chart",
				toggle: sw("AI Untouchables", "on", "off"),
				body: [
					"Each AI team marks up to two franchise players as untouchable: the best player of a contender, or a young star it's building around. It only trades them if you overwhelm it, at about twice their usual trade value.",
				],
			},
			{
				title: "Trade Value Chart",
				where: "Trading Block → Trade Value Chart",
				toggle: sw("Trade Value Chart", "on", "on"),
				body: [
					"Every player and first round pick in the league, ranked by the trade value a team of your choice puts on it, with the same terms as the Why? explanations. It's the AI's own math, so you can see what it would take before you call.",
				],
				tips: [
					"Pick the team you want to trade with in the menu: a rebuilding team ranks picks and young players higher than a contender does.",
				],
			},
		],
	},
	{
		id: "draft",
		title: "Draft & scouting",
		intro:
			"What you see of prospects is what your scouts see. Everything below works together: the scouting budget and department narrow the fuzz, reports and boards turn it into rankings, and the draft itself has lottery night, a combine, trades and stashing.",
		entries: [
			{
				title: "Scouting system and fog of war",
				where: "Draft Scouting (scouting points); every prospect's ratings",
				toggle: CORE,
				body: [
					"Prospects' ratings, potential, archetypes and comps are fuzzed, and get sharper with scouting budget and looks. Your scouting budget gives you scouting points every season to spend on individual prospects.",
				],
				steps: [
					"Open Draft Scouting: the top line shows your scouting points left this season.",
					"Assign a scout (1 point) or attend a workout (3 points) on a prospect to narrow how far off your view of his ratings can be; each look also improves his scout report's confidence ranges.",
					"Spend on the prospects you might actually pick: the fuzz on the rest stays wide.",
				],
				images: [
					img(
						"draft-scouting",
						560,
						"Draft Scouting page with scouting points, the linked college league card and ratings regeneration",
						"Draft Scouting: scouting points, the linked college league card and the regenerate tools.",
					),
				],
			},
			{
				title: "Draft Scouting additions",
				where: "Draft / College → Draft Scouting",
				toggle: `${sw("College & Overseas Stats", "on", "on", "Generate Pre-Draft Stats Automatically: on for new leagues")}; ${sw("Ratings Regenerator", "on", "on", "Re-randomize New Draft Classes off")}`,
				body: [
					"Generate college or overseas stats and honors for each draft class; they show on player pages tagged College/Overseas but never count as pro stats. Extra columns: traits, archetype, comps, scouts' consensus, flags and AgeProd (production for his age).",
				],
				how: [
					"The ratings regenerator rerolls a class's builds (one class or all) while keeping each prospect's ovr, pot and height; it can aim a prospect at an archetype. Preview, apply, undo or restore the originals.",
				],
			},
			{
				title: "College/Overseas season and March Madness",
				where:
					"Draft Scouting → College/Overseas (standings, AP Top 25, conference tournaments, selection, March Madness, NIT, overseas)",
				toggle: CORE,
				body: [
					"Each draft class plays a light college season with an AP poll, conference tournaments and the 68-team NCAA tournament, and every prospect gets a pre-draft record with teams, stats, recruiting rank, draft stock, injuries, transfers, redshirts, overseas and pathway careers.",
				],
				how: [
					"More pre-draft paths: transfers that follow coaching changes, a pro pathway program a few elite high school prospects join instead of college, and overseas leagues in tiers that prospects climb as they improve.",
					"Pre-draft injuries: most prospects are clean, some missed games, a few had a major injury or a medical redshirt (more often with low durability).",
				],
				examples: [
					{
						title: "A March Madness summary",
						text: [
							'"National Champion: Texas A&M (39-3, 2 seed, South)." Lawrance Lamb made the NCAA All-Final Four team; C.J. Revels was the Final Four\'s Most Outstanding Player. Both show the run on their pre-draft record.',
						],
					},
				],
				images: [
					img(
						"march-madness",
						440,
						"College/Overseas tab on March Madness with the season summary and the Final Four bracket",
						"College/Overseas → March Madness for one draft class.",
					),
				],
			},
			{
				title: "Draft Board",
				where: "Draft Scouting → Draft Board; Draft page",
				toggle: sw("Draft Board", "on", "on", "Auto Draft From My Board on"),
				body: [
					"Rank prospects, give them tiers and notes. When auto drafting for you, the top available player on your board is picked. Your Scouting Director updates the board every week; lock or drag players to keep them where you put them.",
				],
				steps: [
					"Open Draft Board. Use the arrows (or drag) to move a prospect, × to drop him, the lock to keep him in place.",
					"Set a Tier and notes per prospect; Start from scouts' top 30 or Clear ranks to restart.",
					"Leave Auto draft from my board on: when your pick is made automatically, the highest ranked prospect still available is taken.",
				],
				examples: [
					{
						title: "A board row",
						text: [
							"1 · Michael Jennings, C, 19, 49/74, scouts' rank 1 (low confidence), comp Gheorghe Mureșan (loose), Pro pathway: Ascent Pro Pathway, 14.4 pts, 10.8 reb, 0.6 ast.",
						],
					},
				],
				images: [
					img(
						"draft-board",
						560,
						"Draft Board with the Director's weekly update, ranks, tiers, scouts' rank and comps",
						"Draft Board: your ranks, the scouts' consensus, comps and pre-draft lines.",
					),
				],
			},
			{
				title: "Mock Draft, class shapes and real comps",
				where: 'Draft Scouting → Mock Draft; prospect page "Plays like"',
				toggle: CORE,
				body: [
					"A two-round mock draft of where AI teams will pick and why, a shape for each draft class, simulated pro careers for prospects, and 3 real NBA comps per prospect.",
				],
				how: [
					"Mock draft: on the scouts' consensus (the media's consensus big board, else your scouts' list), each team picks by its needs and strategy, in its real pick order, with a one-line reason (\"Best player available on their board · Productive for his age\", \"Their GM loves upside\"). Rerun mock draft for another lottery draw. It never sees the true order or the AI teams' private boards, so the real draft will differ.",
					"Mock draft track record: once a few drafts have passed, a table shows how many of the mock's top 14 (as it stood when each draft started) went in that exact slot or within 3 picks.",
					"Class shapes: typical, deep, top-heavy, weak, a generational talent, guard-heavy or big man, international, high-upside... reshaping talent, positions, ages and origins within realistic bounds, so the average class is as good as before.",
					'Real comps: the 3 real NBA players whose young seasons look most like the prospect as your scouts see him, with how close and what each became ("Plays like: Jarrett Allen (2017-18, age 20), loose, became: All-Star so far"). Not in college leagues.',
				],
				images: [
					img(
						"mock-draft",
						560,
						"Mock Draft with the class shape note and each pick with its reason",
						"Mock Draft: the class shape and why each team picks whom.",
					),
					img(
						"prospect",
						420,
						"Prospect player page with his pre-draft line and Plays like comps",
						"A prospect's page: before the draft, and three real comps.",
					),
				],
			},
			{
				title: "AI drafting by need and draft-night trades",
				where:
					"Draft page (Draft-night offers, Shop this pick, Pick value chart)",
				toggle: CORE,
				body: [
					"AI teams draft by their own scouts' board, need and strategy (contenders want players who are ready, rebuilding teams want ceiling), and trade picks on draft night. A pick value chart, built from this class's prospects, shows what each pick is worth.",
				],
				how: [
					"Every AI team has its own read of every prospect: his true value plus an error that is smaller for a team with a bigger scouting budget (and a better Scouting Director), part shared with the media and part the team's own. So teams disagree, prospects slide and teams reach, and a well-scouted team drafts better. Your own team on auto draft picks from your scouts' list (or your Draft Board), never from the true value.",
					"When the draft starts, outlets report what a few teams picking in the top 14 are said to like. The reports are right about 60% of the time.",
					"The morning after the draft, the media grade every team's haul against the consensus big board (A to F on a curve); three drafts later the class is regraded by how it turned out, with the steal of the draft (Redraft page).",
					"Right after the draft, AI teams with an open roster spot invite one of the best undrafted prospects to camp on a one-season minimum deal (Undrafted Free Agent Signings, at most 8 a summer).",
					"A top-14 prospect may decline your private workout when your best pick is 8+ spots later; a scout assignment still works.",
				],
				steps: [
					"On the Draft page, a line above the tables says how many picks until yours, the best player left on your board and who the consensus has going at your pick. The Draft-night offers box counts down to your pick.",
					"Trade up on a prospect's row opens a trade for the pick on the clock; Stash on one of your drafted overseas picks stashes him without leaving the page.",
					"Shop this pick asks AI teams for offers; when you're on the clock or close, AI teams may offer to trade up into your pick or down out of theirs.",
					"Open Pick value chart to judge offers: a deep class flattens the chart, a top-heavy one steepens it.",
				],
				images: [
					img(
						"draft-page",
						640,
						"Draft page with draft-night offers, Shop this pick, undrafted players and draft results",
						"The Draft page: draft-night offers and the board.",
					),
				],
			},
			{
				title: "Draft lottery night and combine",
				where: "Draft Lottery (Start lottery night); Draft Scouting → Combine",
				toggle: CORE,
				body: [
					"Reveal the lottery pick by pick, from the last lottery pick up to No. 1, with the odds going in, jumps and falls and team reactions. A combine after the playoffs measures prospects and runs medicals.",
				],
				how: [
					"Combine: measurements, athletic testing and shooting drills for every invited prospect (chosen by the scouts' consensus), with standouts, disappointments, listed vs. measured size and questions about effort. Results narrow your scouting report's athleticism and size grades.",
					"Medicals: each invited prospect gets Clean, Minor concerns or Red flag from his injury history and durability, read by your medical staff (a better scouting and medical budget means a more accurate read). AI teams mark red flags down a little.",
				],
				examples: [
					{
						title: "Lottery night card",
						text: [
							'"The 16th pick in the 2026 draft goes to the Washington Monuments" — Fell from 15th, 7.3% odds of this pick going in. "GM Tino Cohen looks ready to shop the pick for a veteran."',
						],
					},
					{
						title: "Combine notes",
						text: [
							"Standout: Jalen Naumann (G, 94), best 3/4 court sprint 3.01 s, 1st in the class. Listed vs. measured: C.J. Revels was taller than listed: 6'11\" in shoes against a listed 6'10\".",
						],
					},
				],
				images: [
					img(
						"lottery-night",
						620,
						"Draft Lottery Night with Reveal next, the teams still in the running and a revealed pick card",
						"Lottery night: reveal the picks one at a time.",
					),
					img(
						"combine",
						560,
						"Combine tab with standouts, disappointments, listed vs measured and questions about effort",
						"The combine's standouts and surprises.",
					),
				],
			},
			{
				title: "Lottery rules, rookie scale and class size",
				where:
					"League Settings → Draft (Draft Type, Custom lottery max jump); Draft Lottery; contracts of drafted players",
				toggle: CORE,
				body: [
					"The NHL lotteries and the 1990 NBA lottery follow their real rules, the rookie scale follows the NBA's shape with team options, and every class has about 90 prospects for 60 picks.",
				],
				how: [
					"NHL 2021: two draws, and a winner moves up at most 10 spots; a playoff-bubble team that wins is placed 10 spots up and the No. 1 pick goes to the last-place team (25.5% for No. 1 in all). A team can win the draw at most twice in five years. Custom lottery: set Custom lottery max jump for the same rule (0 = no limit).",
					"NBA 1990: the 1990-93 lottery, the 11 worst teams with 11 to 1 chances (16.7% for the worst team); in a league with more non-playoff teams, the rest pick in record order after them.",
					"The lottery table shows each team's possible range next to its chances (e.g. 1-5).",
					"Rookie scale: No. 1 is 25% of the max contract, falling quickly at first and then slowly to twice the minimum at No. 30; second-rounders get the minimum. First-rounders sign for 2 years plus team options on years 3 and 4 (the year 4 option comes once year 3 is exercised), second-rounders for 1 year plus a team option.",
					"Draft classes have 1.5 prospects per pick; the extra ones are fringe prospects, so the top of the class is as strong as before and about 30 go undrafted, the best of them invited to camps.",
				],
			},
			{
				title: "Draft-and-stash",
				where: "Player page; Roster (Stashed overseas); Trade",
				toggle: `${CORE} (not in college leagues)`,
				body: [
					"Draft a prospect whose last pre-draft season was with a club overseas and keep his rights while he keeps playing there: no roster spot and no salary.",
				],
				how: [
					"He develops like any player and adds an overseas season each year. Bring him over in a later offseason: a rookie-scale contract within a year of the draft, otherwise a market contract, plus a buyout of his club contract as a team expense.",
					"Rights lapse 4 seasons after the draft or at age 27, and can be traded. AI teams stash at most one second-round pick a draft (a handful a year league-wide), when they have no roster spot for him or he is a raw 20-year-old far from playing.",
					"Your own drafted overseas picks have a Stash button on the Draft page.",
				],
				tips: [
					"A stash is a free roster spot in a deep second round: draft the overseas prospect and bring him over once he's ready.",
				],
			},
			{
				title: "Scouting reports, cones and big boards",
				where:
					"Player dropdown → Scouting; Draft Scouting → Big Boards; Print scouting card",
				toggle: `${CORE} (${sw("Scouting Summaries on Lists", "off", "off")})`,
				body: [
					"Written scouting reports for any player (letter grades with ranges, comparisons, floor and ceiling, offense/defense breakdowns, flags, a development plan, team fit and a bottom line), only from what your scouts can see. Big Boards shows rankings from several made-up media outlets with their own philosophies.",
				],
				how: [
					"Grades are relative to the league's players at his position this season. The width of each grade range is how sure your scouts are; Confidence (Low, Medium, High) sums it up.",
					"Projection cone: floor / median / ceiling outcomes. Stock up/down history and a printable scouting card.",
					"Big Boards outlets: The Hoop Ledger (consensus), Ceiling Report (upside), Box Score Bureau (production), The Vertical Lab (athleticism) and Draft Wire Daily (consensus and buzz), with an early-season and midseason edition; arrows show moves since the last edition, and green/red cells a big disagreement with the consensus.",
					"Scouting Summaries on Lists: a short summary under each free agent, the players in a trade, hover cards on the Draft Board and Mock Draft, playoff opponent scouting and a draft preview in the Newspaper.",
				],
				examples: [
					{
						title: "A scouting card",
						text: [
							'Gregory Cornelius, G, 30: 2-Way Off-Bounce Shotmaker. Floor: quality starting guard · Ceiling: All-Star. Overall A- to A, confidence High. Shooting A to A+ ("Defenses have to respect his shot everywhere"), perimeter defense D to C- ("Gets beat off the dribble") but interior defense B+ to A. Written by a pro scout whose specialty is shooting, with a second scout\'s opinion dashed on the radar chart.',
						],
					},
				],
				images: [
					img(
						"scouting-report",
						620,
						"Scouting card with overall grade, floor and ceiling, graded skills and a radar chart",
						"A scouting card: grades with ranges, floor and ceiling, and the radar chart.",
					),
					img(
						"big-boards",
						560,
						"Big Boards with five outlets and a consensus table",
						"Big Boards: five outlets and how far each strays from the consensus.",
					),
				],
			},
			{
				title: "Scouts, Director & regions, consensus, track records",
				where:
					"Draft Scouting → Scouts (Scouting Department), Pro Scouting, Staff Report",
				toggle: `Director & regions, consensus & flags always on; ${sw("Scout Specialties & Assignments", "on", "off")}`,
				body: [
					"Your scouting department has a Director, regional scouts with specialties and careers, and a Pro Scouting desk. Scouts disagree: see the consensus slot, the range and red/green flags. Three seasons after each draft, scouts' calls are graded in track records.",
				],
				how: [
					"Department quality (0–100) comes from the scouting budget: a bigger budget means more and better scouts, tighter grades, earlier red flags and better comparisons.",
					"The Director assigns scouts to five regions (East, West, Midwest/South, International, G League/Prep) by specialty; covered regions are seen more often, so fuzz narrows over the season (tournaments, a late showcase and the combine give big bumps). Set one priority (or Auto). Blind spots stay uncertain.",
					"Specialties: a region, a position group (guards or bigs) or a skill (shooting, athleticism). Looks in his specialty narrow fuzz more and sharpen report notes.",
					"Consensus: every scout who has seen a prospect gives his own grade; the room Agrees, is Mixed or Split (a wide split means less is known), with up to four red and green flags from character, effort, the pre-draft record and ratings.",
					'Scouts have careers: experience, reputation from hit rates, a favorite prospect ("our guy"), poaching, promotion and retirement.',
				],
				images: [
					img(
						"scouting-department",
						640,
						"Scouting department with the Director, region coverage, three scouts and assignments",
						"Scouting Department: the Director's region coverage, the scouts and their assignments.",
					),
				],
			},
			{
				title: "Frozen pre-draft ranks and Draft History extras",
				where: "Draft page; Draft History",
				toggle: `Frozen ranks always on; Redraft and Pick Value tabs with ${sw("Extra Frivolities", "on", "on")}`,
				body: [
					"Each prospect's rank is frozen when the draft starts, so the Draft page shows his pre-draft rank next to a separate Best available order, and drafted players show the pick they went at next to their pre-draft rank (steals and reaches). Draft History adds the Hall of Fame rate by draft slot, plus Redraft and Pick Value tabs.",
				],
			},
		],
	},
	{
		id: "college",
		title: "College mode",
		entries: [
			{
				title: "Playing a college program",
				where: "New League → College",
				toggle:
					"Set at league creation (league type and level); cannot be changed later",
				body: [
					"Coach a school instead of a pro team. Choose a level (power conferences, major conferences or all of Division I). College rules: two 20-minute halves, a 30-second shot clock, 5 fouls, the one-and-one bonus from the 7th team foul of a half (two shots from the 10th). 13 scholarships, and no contracts, trades, free agency or finances.",
				],
				how: [
					"A school's prestige (conference strength and history) seeds its roster talent, recruiting pull, poll reputation and expectations. Team ratings use a college scale: the best programs read in the high 80s, the weakest in the 40s.",
					"The season: conference games, a weekly AP Top 25 (62 voters), NET, conference tournaments, Selection (the bubble: last four in, first four out), the national tournament with a First Four (68 teams in a full league; 64/32/16 by league size) and the NIT.",
					"The offseason: graduation, the pro draft (seniors and the best underclassmen leave), the transfer portal, recruiting signings and the coaching carousel. Departures & Arrivals shows who left and who came.",
					"Awards: Player, Defensive Player and Freshman of the Year, the tournament's Most Outstanding Player, conference Players of the Year and All-Conference teams. A College Hall of Fame inducts a seeded class of 2–4 of the best college careers each season.",
				],
				steps: [
					"Recruiting: open Recruiting and star targets in priority order (up to 3 per opening count). Each week you get recruiting points to spend on actions: scout, contact, home visit, official visit, offer, NIL. Interest builds week by week; recruits commit during the season. Auto recruiting (on by default) does it for you.",
					"Redshirts: the Redshirt button on Roster for freshmen who haven't played this season sits them for the year and extends their eligibility.",
					"Transfer portal: the play menu stops in the portal phase; unhappy bench players may enter, and you can recruit portal players to fill open scholarships.",
				],
				tips: [
					"Recruits weigh distance to campus (real school locations), playing time and prestige: a program close to home with open minutes beats a bigger name for many of them.",
				],
				caveats: [
					"Pro-only features (trades, finances, AI GMs' trade behavior, the Hall of Fame ballot, Bracket Challenge, Executive of the Year) are off in college leagues.",
				],
			},
			{
				title: "College options",
				toggle:
					"College Quick Sim (on for the major and full levels), College NIT (on for new college leagues), College Conference Realignment (on for new college leagues; Years Between Realignments 4)",
				body: [
					"Quick sim plays games that don't involve your team with a fast statistical model calibrated to the full sim, so hundreds of schools sim several times faster (your games, conference tournament finals and the national tournament always use the full sim). The NIT is a second postseason tournament for the best teams not selected. Realignment moves outgrown programs to stronger conferences every few seasons.",
				],
			},
			{
				title: "Linked college league",
				where: "Draft Scouting → Linked college league card (pro leagues)",
				body: [
					"Run a college league next to a pro league in this browser and link them: when the pro season is over, the college league's latest class of departing players is imported as the pro draft class, keeping their college stats and history.",
				],
				steps: [
					"Create a college league and a pro league in the same browser.",
					"In the pro league, open Draft Scouting → Link a college league… and pick it.",
					"Imports happen automatically at the end of each pro season, or press Import latest class now. A player is never imported twice; Unlink ends it.",
				],
			},
		],
	},
	{
		id: "staff",
		title: "Coaching staff",
		entries: [
			{
				title: "Coaching staff",
				where:
					"Team → Coaching Staff; League History → Coaches; a page per coach",
				toggle: CORE,
				body: [
					"Every team has a head coach and assistants with ratings (development, offense, defense, motivation, game prep, player management), a style, systems and a contract. Hire and fire coaches; salaries are coaching expenses. Coaches drive development and the in-game decisions described in Game simulation.",
				],
				how: [
					"The staff's player development level replaces the old coaching budget's effect on progression; the page ranks it among the league's staffs and shows the yearly progression it's worth.",
					"Each head coach shows his systems, scheme fit with your roster (who helps, who hurts, which systems would fit better), installation progress, job security, reputation (results against expectations) and personality.",
					"On game day: offense, defense, game management and motivation ratings, split by who contributes (the head coach and each coordinator).",
				],
				examples: [
					{
						title: "A head coach card",
						text: [
							"Artur Bondarenko, 50, first season here: Offense Pace & Space, Defense Pack the Paint. Scheme fit 50 (average): Gregory Cornelius and Chase Joseph help, Chris Brohm hurts; the roster would fit Heliocentric PnR (60) or Switch Everything (70) better. Installation 100%. Job security 93 (safe), reputation 44 (unproven). Staff development level 55: 4th of 30, worth +5.6% yearly progression.",
						],
					},
				],
				images: [
					img(
						"coaching-staff",
						640,
						"Coaching Staff page with the head coach's systems, scheme fit, job security and what the staff does",
						"Coaching Staff: the head coach's card and what the staff does for the team.",
					),
				],
			},
			{
				title: "Coaching staff depth and coaching trees",
				where: "Coaching Staff; Staff Report → Development; coach pages",
				toggle: CORE,
				body: [
					"Three more staff jobs (shooting coach, strength & conditioning, video/analytics coordinator), development plans for every player each offseason, and coaching careers with coaching trees.",
				],
				how: [
					"Development plans: the staff picks a focus for each player from his weaknesses, archetype and role (Finishing, Add a three, Free throws, Playmaking...), shifting a small part of his yearly development toward those sub-ratings. Set a team priority or override per player on the Staff Report.",
					"Careers: new coaches start as assistants and are promoted; good assistants are hired away as head coaches and carry their mentor's systems, and a team familiar with a system installs it faster.",
					"Former players: retired players (4+ seasons) can go into coaching 0-5 years after retiring, more often with high basketball IQ, point guards, long careers, All-Star games, titles and leadership. Most start in the assistant job their game points to (shooters as shooting coaches); a rare star goes straight into the head coach pool. Their systems lean on how they played. With AI GM personalities on, a great former player (Hall of Fame, 3+ All-Star games) is now and then hired as an AI team's GM, more likely by a team he played 10+ productive seasons for. Player, coach and GM pages link to each other.",
				],
			},
			{
				title: "Player–coach relationships",
				where: "Player Contract & Mood panel; coach pages",
				toggle: sw("Player–Coach Relationships", "on", "off"),
				body: [
					"Each player builds a relationship with his head coach over the seasons they spend together: Very close, Good, Neutral, Strained or Broken.",
				],
				how: [
					"It moves a little each season with playing time against his role, how he developed, the coach's personality against the player's ego, winning and loyalty.",
					"It nudges his mood (a Coach relationship item, at most ±1.5): re-signing with a coach he trusts is easier, with one he clashed with harder, and a free agent prefers a team whose coach he knows. It also sizes his development plan.",
				],
				tips: [
					"Relationships are with the head coach: a new head coach starts every player over at Neutral, so think twice before firing a coach your star is Very close with.",
				],
			},
			{
				title: "Coach market & succession",
				where: "Coaching Staff (Coach market panel, Interest, Interview)",
				toggle: sw("Coach Market & Succession", "on", "off"),
				body: [
					"Hiring a coach becomes a market: interview up to 3 candidates per offseason, make salary offers, and name an associate head coach as heir.",
				],
				how: [
					"An interview reveals a candidate's systems, personality, development leaning and fit with your roster (with some noise). Candidates weigh team success, market size and salary, and AI teams make competing offers for the best ones: match or lose him.",
					"Your associate head coach grows toward head coach ratings and, when the head coach leaves, is promoted at once and keeps the players' system familiarity. A coach fired during the season is replaced by an interim; at season end you keep or replace him.",
				],
			},
			{
				title: "Staff Report and delegation",
				where: "Team → Staff Report (Draft Scouting tab); dashboard",
				toggle: CORE,
				body: [
					"Choose Auto, Suggest or Manual for scouting assignments, development plans, staff hiring and the draft board. The report gives one recommended action per area, a season scorecard and budget recommendations.",
				],
				how: [
					"Auto: the staff does it. Suggest: the staff proposes, you confirm. Manual: you do it.",
					"Scorecard per season: development (how your young players' ratings changed vs. the league), scout hits (how your draft picks 2–5 seasons ago turned out against the slot), and injury games (missed games vs. the league's average per team).",
				],
				examples: [
					{
						title: "A first-season scorecard",
						text: [
							"2026: scout hits 4 of 6 (67%); injury games 35 vs. 87 for an average team — the Medical budget and a healthy roster paid off. Development: no young players yet to judge.",
						],
					},
				],
				images: [
					img(
						"staff-report",
						640,
						"Staff Report with delegation toggles, the staff scorecard, scouting and development plans",
						"Staff Report: delegation, scorecard and each area's plan.",
					),
				],
			},
		],
	},
	{
		id: "front-office",
		title: "Front office & finances",
		entries: [
			{
				title: "AI GM personalities",
				where:
					"League History → Front Offices; GM cards on AI team pages; GM profile pages; news",
				toggle: CORE,
				body: [
					"Every AI team has a general manager with a name, a face and fixed leanings (win-now or patient, analytics or old-school, risk, luxury tax, draft picks, how often he trades, loyalty, free agency and draft approach) that shift its trades, signings, re-signings, draft picks, team strategy and coach hires a little.",
				],
				how: [
					"Owners fire GMs who fall short of expectations for too long (the preseason projection of wins, plus playoff success), and replacements come through a GM carousel in the news. GM History shows your record against each one.",
					'Leanings appear as words ("Win-now · Analytics · Trades picks"); exact numbers show only in God Mode. Your team has no GM unless you\'re in spectator mode or auto play.',
				],
				tips: [
					"Shopping a veteran? Old-school, win-now GMs pay more for proven players; a GM who hoards picks won't give you his.",
				],
				images: [
					img(
						"front-offices",
						520,
						"Front Offices tab listing each AI general manager with style, finance style and record",
						"Front Offices: every GM's leanings, finance style and record.",
					),
				],
			},
			{
				title: "AI GM finance styles",
				toggle: CORE,
				body: [
					"Each AI general manager has a finance style (spendthrift, frugal, analytics-first, player development, facilities builder or balanced) that decides how he runs the team's money within the owner's budget: department budgets, ticket prices, luxury tax willingness, arena projects and commercial deals. The owner's type wins where they disagree.",
				],
			},
			{
				title: "Front office budget",
				where:
					"Team → Finances (Front office budget, What your spending bought); Free Agents Proj column",
				toggle: `${CORE} (needs the budget setting)`,
				body: [
					"Six departments (Scouting, Analytics, Medical, Travel & Sports Science, Coaching, Facilities) funded from an owner-set envelope that grows with market size: more in one means less elsewhere, and spending over the envelope costs owner mood.",
				],
				how: [
					"Each slider shows your rank and the league average, plus what it buys. Scouting: scouts and prospect rating error. Analytics: narrower projection ranges in trades and free agency and better coach game management. Medical: shorter injuries, a lower injury rate and faster recovery for older players. Travel & Sports Science: less travel, back-to-back and 3-in-4 fatigue. Coaching: development. Facilities: player mood and ticket demand.",
					"Effects are bounded with diminishing returns and neutral at average spending. A season review (What your spending bought) shows the result.",
				],
				examples: [
					{
						title: "One team's budget",
						text: [
							"Planned $117.73M of a $117.5M envelope ($230k over, within what the owner allows). Scouting 39 (13th): 3 scouts, prospect rating error −8.3%. Medical 41: injury duration −2.8%, injury rate −1.6%, 30+ recovery −2.3%. Coaching 55 (4th): progression +5.6%. What it bought: 3 injury games saved, a prospect rating error of 2.5 ovr (2.7 at an average scouting budget), 3.5% travel fatigue saved.",
						],
					},
				],
				images: [
					img(
						"front-office-budget",
						760,
						"Team Finances front office budget with six department sliders and their effects",
						"Front office budget: six departments and what each level buys.",
					),
				],
			},
			{
				title: "Owner's Office",
				where: "Team → Owner; Team → Finances; owner messages",
				toggle: sw(
					"Owner's Office",
					"on",
					"off",
					"not in college leagues; needs budget",
				),
				body: [
					"Every preseason the owner holds a budget meeting: a payroll ceiling (and whether he'll pay luxury tax), a profit target and a win target. At season end the results against those goals nudge his mood. You can also start arena and facilities projects.",
				],
				how: [
					"The owner has a name and personality: patience sets the firing line, meddling how often he makes mid-season requests and ultimatums, loyalty to stars, luxury tax appetite. Each request has an explicit mood stake; his mandates can be overridden for a mood cost.",
					"Projects (renovation, practice facility, new arena) are paid from cash over several seasons and raise your facilities level when done (a new arena adds seats).",
					"The Owner page shows his mood, the projected evaluation and your job status (a hot-seat call).",
				],
				images: [
					img(
						"owner",
						420,
						"Owner page with personality, job status, owner mood and budget meeting",
						"The Owner page: personality, job security and the budget meeting.",
					),
				],
			},
			{
				title: "Commercial deals & ownership",
				where: "Team → Finances",
				toggle: sw(
					"Commercial Deals & Ownership",
					"on",
					"off",
					"Revenue Sharing 10%, payout equal (or to small markets); needs budget",
				),
				body: [
					"Sponsorship and local TV become multi-year deals valued by market size, recent success, star power and your arena; at expiry you pick one of three offers. A league-wide revenue sharing pool takes a share of each team's local revenue and pays it back out.",
				],
				how: [
					"The three offers: long and safe, standard, or a one-season deal with a winning bonus. Rarely a team is sold to a new owner (big spender, bottom line or win now); you get a season's notice if it's yours. Team Finances also gets a season P&L with cash reconciliation.",
				],
				tips: [
					"Take the one-season deal with a winning bonus when you expect a big year, then sign long once your success has raised the value.",
				],
			},
		],
	},
	{
		id: "settings",
		title: "Settings & toggles",
		entries: [
			{
				title: "Where the switches live",
				where:
					"Tools → League Settings → League Extras tab; New League → League extras categories",
				body: [
					"Still switchable: Newspaper, Wrapped, Storylines, Games to Watch, Best Games, Award Vote, League Achievements, Trade Grader, Contract Value, Timeline, Records Book, Milestones, Rivalries, Series Recaps, League Eras, Hall of Fame Ballot, Unretirements, Career Endings, Feat Rarity, Season Odds, play-by-play display and storage, Shot Zones, Shot Profiles, 2K Badge Effects in Sim, Archetypes, Generation Presets, Trade Requests, Holdouts, League Parity, Trade Explanations, AI Trade Offers, Trade Market, Three-Team Trades, College & Overseas Stats, Ratings Regenerator, Draft Board, Player–Coach Relationships, Coach Market, Scout Specialties, Owner's Office, Commercial Deals, Extra Frivolities, Custom Shot Clock, One-and-One.",
					"Each tab of League Settings saves only its own settings.",
				],
				tips: [
					"Use the Filter settings box at the bottom of League Extras to find a switch by name.",
				],
			},
			{
				title: "Removed features",
				body: [
					"Spread Out Matchups, player nicknames and the old extended skill badges were removed (2K Badges replace them).",
				],
			},
			{
				title: "League salt",
				body: [
					'Each new league gets a hidden random salt, so two leagues with the same players no longer repeat the same "random" outcomes (personalities, eras, rumors, aging curves).',
				],
			},
			{
				title: "Dark mode",
				body: [
					"Colors used by fork pages (flags, grades, warnings) are adjusted for readable contrast in the dark theme.",
				],
			},
		],
	},
	{
		id: "god-mode",
		title: "God Mode extras",
		entries: [
			{
				title: "Customize Player",
				where: "Player page → Edit",
				body: [
					"Edit expanded ratings, sub-ratings and trait sliders. Regenerate build rerolls a player's ratings shape while keeping ovr, pot and height (preview, pin ratings, reroll). Reset to generated face undoes face edits; Allow aging lets an edited face keep aging.",
				],
			},
			{
				title: "Schedule editor",
				body: [
					"Validate schedule panel, Auto-repair 3-in-4s, and regeneration with marquee games.",
				],
			},
			{
				title: "Exact numbers",
				body: [
					"God Mode shows exact numbers where the normal game shows words or ranges: AI GM leanings, injury lengths, some counts.",
				],
			},
			{
				title: "Injury rate",
				where: "God Mode → Injuries",
				body: [
					"New basketball leagues start at double the stock injury rate (0.00025); you can change it here.",
				],
			},
		],
	},
	{
		id: "tools",
		title: "Tools & exports",
		entries: [
			{
				title: "CSV downloads",
				where:
					"Download CSV menu at the top right of fork pages; ⋮ menu of tables",
				body: [
					"Every table on fork pages (Draft Board, Records Book, Milestones, Rivalries, Storylines...) can be downloaded as CSV. Exactly what you see is exported, scouting fuzz included.",
				],
			},
			{
				title: "Download players (PDF/JSON/CSV)",
				where:
					"⋮ menu of any player table; Download player button on a player page",
				body: [
					"Export the players a table shows as a multi-page PDF profile (face, ratings, stats, traits, college stats, awards, optional game log; optionally one PDF per player in a zip), JSON or CSV.",
				],
				how: [
					"Export profile on a player page (Complete Profile Export, always on) includes everything his pages show: recruiting, playoffs and tournaments, coaches by season, award finishes and votes, the tracking profile, contract and mood history, every news entry and his legacy.",
				],
			},
			{
				title: "Game and season data",
				where: "Game Log → Download game data; team pages",
				body: [
					"Download a game's pregame context, team and player context and analytics as a CSV zip, a season data pack, or a team season export.",
					"The game file also lists each team's starters, team and player streaks, award race standings of the game's players, the pregame prediction vs the result, timeouts, shot zones and the final shots; tick Include player profiles to add every player's Export profile to the zip.",
				],
			},
			{
				title: "Face Style Gallery",
				where: "Tools → Face Style Gallery (in or out of a league)",
				body: ["See every option of each face part drawn on sample faces."],
			},
			{
				title: "Performance tips",
				where:
					"Tools → League Settings (General: Save Play-By-Play) and the League Extras tab",
				body: [
					'Save Play-By-Play: "My team\'s games, other games for a week" (the default for new leagues) keeps play-by-play for good only for your team\'s games, playoff games and games with a note or a statistical feat. It is the biggest part of a box score, so this cuts memory, disk use, saving and loading time a lot in long leagues. "My team\'s games only" or "None" save even more; "All games" keeps everything as before.',
					"While a long sim runs, the page you have open is redrawn about once a second instead of after every day, so simming from a heavy page (Newspaper, Power Rankings, a big table) costs much less. For the fastest sims, sim from the dashboard or a light page.",
					"Measured costs of a simmed season (on a fast machine, the whole regular season and playoffs take about 50 s of CPU with everything on): saving play-by-play for all games about +5 s, Player Traits +3 s, Injury Depth +2.5 s, Matchup Defense, Shot Share Model, Advanced Tracking Stats and 2K Badges about +2 s each; Archetypes cost nothing during the season but about +8 s when a league is created and +6 s each offseason. Newsroom pages (Newspaper, Storylines, Wrapped) and the Scouting System cost very little; switching one off stops its background work.",
					"Pages are loaded the first time you open them, so the game starts with about a third less code to load; the first visit to a page fetches its part while its data is being worked out. Most of a league's creation and of each offseason goes to potential estimates and archetype readings; turning Archetypes off saves several seconds there.",
					"Delete Old Data (Tools → Danger) shows which kinds of data take the most space and can remove old box scores and logs, which makes long leagues load and save faster.",
				],
			},
			{
				title: "Delete Old Data storage sizes",
				where: "Danger → Delete Old Data",
				body: [
					"Shows how much storage each kind of data uses; long leagues automatically slim old rivalry logs and box scores.",
				],
			},
		],
	},
];
