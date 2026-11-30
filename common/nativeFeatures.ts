// Central registry of the fork's native features ("League extras"). Each entry is one feature with its on/off switch and
// any key options. Everything else is derived from this list: the game attribute types and defaults, the league file
// JSON schema, the settings form (the "League extras" category), the settings view, the UI sync and the helpers that
// gate menu items, links, dashboard cards and background work. Adding a feature toggle = adding one entry here, then
// gating the feature's code with nativeFeatureEnabled (worker) / useNativeFeature (UI). See docs/native-features.md.
//
// The data lives here (root common/, shared with the build tools for the JSON schema); src/common/nativeFeatures.ts
// re-exports it with helpers bound to the current sport. Import from there in game code.

export type NativeFeatureSport =
	| "basketball"
	| "football"
	| "hockey"
	| "baseball";

type NativeOptionDef = {
	// Game attribute key
	key: string;
	name: string;
	description: string;
	type: "bool" | "int" | "float" | "string";
	default: boolean | number | string;
	// For type "string": the allowed values, as in a settings form select
	values?: readonly { key: string; value: string }[];
	// Shown with a % sign, the value is stored as a percentage (10 means 10%)
	decoration?: "percent";
	min?: number;
	max?: number;
	// The key is already a game attribute declared elsewhere (types, defaults, schema), so only its settings form entry
	// comes from here
	existing?: true; // Part of the fork's main model (see NativeFeatureDef core): forced to its default, not shown in the settings forms
	core?: true;
};

export type NativeFeatureDef = {
	id: string;
	// Game attribute key of the on/off switch
	key: string;
	name: string;
	description: string;
	// Default for existing leagues (missing game attribute) and for new leagues unless defaultNewLeague is set
	default: boolean;
	defaultNewLeague?: boolean;
	// Only available in these sports. Omit for all sports.
	sports?: readonly NativeFeatureSport[];
	existing?: true;
	// false: the feature needs contracts, trades or a draft, so it is always off in a college league (leagueType "college")
	college?: false;
	// Part of the fork's main model: no longer a setting. It is left out of the settings forms (its options still show,
	// unless they are core too) and every league has it on: new leagues by their defaults, existing leagues and league
	// files when they are loaded (worker core/league/forceCoreFeatures.ts, which also runs the conversions that turning
	// it on used to run). A college league still has it off where `college` is false. The game attribute itself is kept
	// (with its old default for a missing value), so code and tests that read it are unchanged.
	core?: true;
	options?: readonly NativeOptionDef[];
};

const BBGM = ["basketball"] as const;

export const NATIVE_FEATURES = [
	{
		id: "newspaper",
		key: "featureNewspaper",
		name: "Newspaper",
		description:
			"Season newspaper with a front page, sections and team editions (League menu, dashboard and history links).",
		default: true,
		sports: BBGM,
	},
	{
		id: "wrapped",
		key: "featureWrapped",
		name: "Wrapped",
		description:
			"Tap-through story decks of a season, a team's year or a player's year, and Compare.",
		default: true,
		sports: BBGM,
	},
	{
		id: "storylines",
		key: "featureStorylines",
		name: "Storylines",
		description:
			"Story cards found in the league's history (upsets, droughts, dynasties, ...).",
		default: true,
		sports: BBGM,
	},
	{
		id: "hype",
		key: "featureHype",
		name: "Games to Watch",
		description:
			"Must-watch score of upcoming games and record chases. When off, no hype is computed anywhere.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "featureHypeDashboard",
				name: "Games to Watch on Dashboard",
				description: "Show the Games to Watch card on the league dashboard.",
				type: "bool",
				default: true,
			},
			{
				key: "featureHypeSchedule",
				name: "Hype on Schedules and Box Scores",
				description:
					"Hype badges under games on the schedules and the hype card above box scores.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "bestGames",
		key: "featureBestGames",
		name: "Best Games & Top Plays",
		description:
			"The season's and all-time best games ranked by the post-game rating, with the reasons, and the top plays (game-winners, buzzer-beaters, big blocks, runs) from saved play-by-play, or from the clutch plays when no play-by-play is saved.",
		default: true,
		sports: BBGM,
	},
	{
		id: "awardVote",
		college: false,
		key: "featureAwardVote",
		name: "Award Vote",
		description:
			"A simulated media vote (100 voters, NBA ballot points, voter noise and narratives) for MVP, DPOY, ROY, 6MOY, MIP and the All-League teams: a projected vote during the season and the full breakdown for past seasons. Does not change who wins unless the option below is on.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "featureAwardVoteStore",
				name: "Save Award Votes",
				description:
					"When awards are given, save the simulated vote with them so past seasons show the same breakdown.",
				type: "bool",
				default: true,
			},
			{
				key: "featureAwardVoteDecides",
				name: "Simulated Vote Decides Awards",
				description:
					"Give MVP, DPOY, ROY, 6MOY, MIP and other league-wide player awards to the winner of the simulated vote instead of the best formula score.",
				type: "bool",
				default: false,
			},
		],
	},
	{
		id: "leagueAchievements",
		key: "featureLeagueAchievements",
		name: "League Achievements",
		description:
			"Achievements unlocked by the league itself. When off, no achievement checks run after games.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "featureAchievementToasts",
				name: "Achievement Notifications",
				description: "Pop up a notification when an achievement is unlocked.",
				type: "bool",
				default: true,
			},
			{
				key: "featureAchievementsDashboard",
				name: "Achievements on Dashboard",
				description: "Show recently unlocked achievements on the dashboard.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "tradeGrader",
		college: false,
		key: "featureTradeGrader",
		name: "Trade Grader",
		description:
			"Grades for past trades, the Trade Grader page and grade badges on trade summaries and transactions.",
		default: true,
		sports: BBGM,
	},
	{
		id: "contractValue",
		college: false,
		key: "featureContractValue",
		name: "Contract Value",
		description:
			"Contract value index, bargains and albatrosses, and the value index on player salaries.",
		default: true,
		sports: BBGM,
	},
	{
		id: "pbpFlavor",
		key: "featurePbpFlavor",
		name: "Play-by-Play Flavor",
		description:
			"Varied, ratings-aware wording in the live game view. Only changes the text, never results.",
		default: true,
		sports: BBGM,
	},
	{
		id: "pbpLiveGame",
		key: "pbpLiveGame",
		name: "Play-by-Play in Live Games",
		description:
			"Show the play-by-play feed when watching a game live. When off, the score, clock and box score still update live.",
		default: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "pbpBoxScore",
		key: "featurePbpBoxScore",
		name: "Play-by-Play in Box Scores",
		description:
			"Show a saved game's play-by-play in its box score. When off, box scores have no play-by-play tab or button.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "pbpBoxScore",
				name: "Box Score Play-by-Play",
				description:
					"Show the play-by-play as a box score tab, or only after pressing a button.",
				type: "string",
				values: [
					{ key: "always", value: "Always show" },
					{ key: "button", value: "Show on button press" },
				],
				default: "always",
				existing: true,
			},
		],
	},
	{
		id: "storePlayByPlay",
		key: "storePlayByPlay",
		core: true,
		name: "Save Play-by-Play",
		description:
			"Keep each game's play-by-play with its box score, to read or replay later. Uses about 7 KB of storage per game, and it is deleted along with the box score. Live games always show their play-by-play while you watch. When off, no game keeps its play-by-play.",
		default: true,
		sports: BBGM,
		existing: true,
		options: [
			{
				key: "pbpStore",
				name: "Games to Save Play-by-Play For",
				description: "Which games keep their play-by-play.",
				type: "string",
				values: [
					{ key: "all", value: "All games" },
					{ key: "user", value: "My team's games only" },
					{ key: "none", value: "None" },
				],
				default: "all",
				existing: true,
			},
		],
	},
	{
		id: "technicalFouls",
		key: "technicalFouls",
		core: true,
		name: "Technical & Flagrant Fouls",
		description:
			"Rare technical fouls (1 FT, possession unchanged), flagrant fouls (2 FTs and the ball) and ejections in the game simulation.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "customShotClock",
		key: "customShotClock",
		name: "Custom Shot Clock",
		description:
			"Use a shot clock of another length than 24 seconds in the game simulation (30 in college basketball). After an offensive rebound it resets to 10 seconds less than the full clock. Possessions only get longer with a slower Pace setting too.",
		default: false,
		sports: BBGM,
		options: [
			{
				key: "shotClockLength",
				name: "Shot Clock Length",
				description: "Seconds on the shot clock.",
				type: "int",
				default: 24,
				min: 10,
				max: 60,
			},
		],
	},
	{
		id: "oneAndOne",
		key: "oneAndOne",
		name: "One-and-One Bonus",
		description:
			"Before the two-shot bonus (# Fouls Until Bonus), a non-shooting foul gives a one-and-one: the second free throw is only taken if the first is made. College rules: one-and-one from the 7th team foul of a half, two shots from the 10th.",
		default: false,
		sports: BBGM,
		options: [
			{
				key: "oneAndOneFouls",
				name: "Team Fouls Until One-and-One",
				description:
					"The team foul of a period from which non-shooting fouls give a one-and-one.",
				type: "int",
				default: 7,
				min: 1,
				max: 50,
			},
		],
	},
	{
		id: "collegeQuickSim",
		key: "collegeQuickSim",
		name: "College Quick Sim",
		description:
			"College leagues only: games that do not involve your team are played by a fast statistical model calibrated to the full game simulation (scores from the teams' ratings and home court, box scores shared out by minutes and roles), so a league of hundreds of schools sims several times faster. Your team's games, conference tournament finals and the national tournament always use the full simulation. On by default for the major and full levels.",
		default: false,
		sports: BBGM,
	},
	{
		id: "collegeNit",
		key: "collegeNit",
		name: "College NIT",
		description:
			"College leagues only: the NIT, a second postseason tournament for the best teams not selected for the national tournament (32 teams next to a 64-team national tournament, 16 next to a 32-team one, none when the league is too small). Regular season conference champions who lost their conference tournament get automatic bids. It is played alongside the national tournament and its champion is recorded in history. On by default for new college leagues.",
		default: false,
		sports: BBGM,
	},
	{
		id: "collegeRealignment",
		key: "collegeRealignment",
		name: "College Conference Realignment",
		description:
			"College leagues only: every few years (a chance each offseason), programs that have outgrown their conference move to a stronger one nearby, and the conferences they leave fill the spot with the best school of a weaker conference. The new conferences are used from the next season on: schedules, standings, conference tournaments and automatic bids. Moves are in the news and on the Coaching Carousel page. On by default for new college leagues.",
		default: false,
		sports: BBGM,
		options: [
			{
				key: "collegeRealignmentYears",
				name: "Years Between Realignments",
				description:
					"On average, one realignment every this many seasons (never two seasons in a row).",
				type: "int",
				default: 4,
				min: 1,
				max: 50,
			},
		],
	},
	{
		id: "realisticPossessions",
		key: "realisticPossessions",
		core: true,
		name: "Realistic Possession Model",
		description:
			"Possessions play out like in the NBA: a 24-second shot clock (14 after an offensive rebound), fast breaks and half-court possessions, late-clock shots and shot-clock violations, holding for the last shot, 2-for-1s, and intentional fouling late in games. Box score averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "playerTraits",
		key: "playerTraits",
		core: true,
		name: "Player Traits",
		description:
			"Twelve traits (clutch, consistency, durability, shot discipline, off-ball movement, screening, hustle, foul discipline, recovery, handling under pressure, late-game IQ, leadership) that nudge how players perform in games. Derived from ratings plus a stored random component, they average out league-wide. Shown on player pages, Draft Scouting and Advanced Player Search.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "realisticSchedule",
		// College mode builds its own schedule (non-conference, then conference play)
		college: false,
		key: "realisticSchedule",
		core: true,
		name: "Realistic Schedule Length",
		description:
			"The regular season is spread over about 2 days per game (82 games in about 172 days) instead of most teams playing almost every day: each team plays about every other day, with about 14 back-to-backs and at most about one 3-in-4 per 82 games, never 3 days in a row, and an All-Star break. Scales with the number of games. Daily things (injuries healing, free agents' asking prices, AI signings and trades, rumors, ...) keep their pace per season. Takes effect with the next schedule (the next regular season).",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "realisticScheduleDaysPerGame",
				name: "Schedule Days per Game",
				description:
					"Calendar days per game per team the regular season is spread over, All-Star break and trade deadline included (2: 82 games in about 172 days). From 1.85 (about 165 days, more back-to-backs and about 4 3-in-4s per team) to 3 (about 245 days, more days off). Takes effect with the next schedule.",
				type: "float",
				default: 2,
				min: 1.85,
				max: 3,
			},
			{
				key: "realisticScheduleAllStarBreak",
				name: "All-Star Break Length",
				description:
					'Days with no other games around the All-Star Game, its own day included. 0: by season length (3 days for 50+ games, 1-2 for shorter seasons). Takes effect with the next schedule, and in the schedule editor\'s "Place All-Star Game in default position".',
				type: "int",
				default: 0,
				min: 0,
				max: 9,
			},
		],
	},
	{
		id: "marqueeGames",
		college: false,
		key: "marqueeGames",
		core: true,
		name: "Marquee Games",
		description:
			"With Realistic Schedule Length: holiday games on fixed days of the season (an opening night doubleheader with the defending champion, a Christmas slate of 5 games with the best and most hyped teams and rivals, an MLK Day slate), 2-4 national TV games a week picked from the best matchups, and rivalry games spread over the season instead of bunched. The schedule pages, game previews and box scores show them, and marquee and rivalry games get a slightly louder home crowd (with Load, Fatigue & Venue). Takes effect with the next schedule (the next regular season).",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "injuryDepth",
		key: "injuryDepth",
		core: true,
		name: "Injury Depth",
		description:
			"Players returning from injury play under a minutes restriction and have a higher re-injury risk (often the same body part) for a while, some players are injury prone, the second night of a back-to-back is a little riskier and tiring, and teams can rest players on back-to-backs (load management). League-wide injury totals stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "expandedRatings",
		key: "expandedRatings",
		core: true,
		name: "Expanded Ratings",
		description:
			"Three more player ratings: wingspan (length) and perimeter and interior defense, which replace the single defensive IQ in the game sim (defensive IQ stays as their average). Length helps blocks, steals, rebounds, contesting shots and finishing over defenders; perimeter defense guards ball handlers and shooters, interior defense protects the rim. League averages stay the same. Turning it on in an existing league derives the new ratings from each player's current ratings.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "subRatings",
		key: "subRatings",
		core: true,
		name: "Sub-Ratings",
		description:
			"Ten ratings are split into 2-4 sub-ratings each (defense into shot blocking, steals, interior and perimeter defense; three-point shooting into range, catch-and-shoot and off-the-dribble; and so on), shown under each rating on the player page and optionally in the ratings tables. Each rating is the weighted average of its sub-ratings, so the game sim, ovr and everything else are unchanged. New players get a shape (a signature skill, a weakness, a build, a style from their background) and sub-ratings develop with age (shot blocking and leaping fade earlier, range and IQ skills hold longer). Turning it on in an existing league derives each player's sub-ratings from his ratings.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "subRatingsSim",
		key: "subRatingsSim",
		core: true,
		name: "Sub-Ratings in Sim",
		description:
			"Requires Sub-Ratings. The game sim reads the sub-ratings where they are more specific than the rating: shot blocking and standing vertical for blocks, steals and lateral quickness for steals and on-ball defense, interior defense for the rim, catch-and-shoot vs off-the-dribble shooting by whether the shot was assisted (threes and mid-range jumpers), range for how often and how well he shoots threes, post moves for big men's post-ups and touch for small players' short shots, contact finishing for fouls drawn and and-ones, finesse and max vertical for finishing at the rim, handle and ball security for turnovers, vision for assists and pass accuracy for bad passes, straight-line speed for pace and fast breaks. League averages stay the same; only the shape of each player's game changes. With every sub-rating equal to its rating, games are exactly as before.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "subRatingsWide",
		key: "subRatingsWide",
		core: true,
		name: "Wider Sub-Rating Shapes",
		description:
			"Requires Sub-Ratings. Sub-ratings under one rating differ as much as real players' do: a catch-and-shoot specialist who can't shoot off the dribble, a passer who can't shoot from range, a shot blocker who never gets a steal. New players' shapes are wider (sized per rating from real players' stats, shooting and finishing widest), about one in eight is lopsided (one or two sub-ratings 15-25 away from their rating), and a standout no longer drags the rest of its group down as much. Real players' shapes follow their stats more strongly (shrunk only for a small sample), shapes spread less back toward the rating after 24, and a player's role grows its sub-ratings (a spot-up shooter's catch-and-shoot, a primary ball handler's pull-ups and handle). The ratings themselves, ovr and the game's random numbers are unchanged. Only new players get the wider shapes when it's turned on in an existing league.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "ovrV2",
		key: "ovrV2",
		core: true,
		name: "Sim-Calibrated Ovr",
		description:
			"Player ovr weighs each rating by how much it actually helps a team win in the game sim (measured, with separate weights when Expanded Ratings is on), instead of the old formula that overrated basketball IQ, strength and endurance and underrated height, speed, ball handling and three-point shooting. The league's ovr scale stays the same; bigs gain a little and small guards lose a little. Player value leans a little less on PER. Turning it on or off recomputes every player's ovr.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "realisticAging",
		key: "realisticAging",
		core: true,
		name: "Realistic Aging",
		description:
			"Players age more like in the NBA: basketball IQ and free throw shooting keep improving into the late 20s, shooting holds into the early 30s, speed and jumping fade a little from about 26 and faster after 30 (a little faster for big men), and strength holds until about 30. With Expanded Ratings, old guards no longer turn into interior defenders. Secret aging curves (Player Traits) still apply on top.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "careerAging",
		key: "careerAging",
		core: true,
		name: "Career Aging",
		description:
			"How a player ages depends on his career: heavy career and playoff minutes bring the decline on sooner, major injuries (torn ACL, Achilles, knee, leg) take some speed, jumping and endurance (bounded; about 40% of it comes back over the next two seasons, unless he's never the same), high flyers and slashers decline faster after 30 while shooters, passers and post players age gracefully, and fading veterans can keep improving a specialist skill (catch-and-shoot, passing, post moves) into their mid 30s. Retirement depends on his role, minutes, contract, a recent title, injuries and career milestones, and veterans take the minimum to chase a ring with a contender, and AI teams that aren't rebuilding keep or sign useful veterans (33-37, good enough for their top 13) on one season minimum deals instead of cutting them for younger filler, so more players last into their late 30s like in the NBA. The league's average development is unchanged.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "perimeterDefense",
		key: "perimeterDefense",
		core: true,
		name: "Perimeter Defense",
		description:
			"Credit for perimeter defenders: steals go more to quick on-ball defenders (league steal totals unchanged), and the default DPOY and All-Defensive formulas weigh steals more and defensive win shares (inflated by defensive rebounding) less. Awards with an edited formula are not changed.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "perimeterDefenseAllDefensive",
				name: "All-Defensive Teams by Position",
				description:
					"How the All-Defensive teams are filled. Positionless: the best scores (like the NBA since 2024). One guard: at least one guard (PG, SG or G) on every team. Guards, forwards, center: 2 guards, 2 forwards and a center on every team, like the NBA before 2024 (a GF can be a guard or a forward, an FC a forward or a center).",
				type: "string",
				default: "oneGuard",
				values: [
					{ key: "none", value: "Positionless" },
					{ key: "oneGuard", value: "One guard" },
					{ key: "gfc", value: "Guards, forwards, center" },
				],
			},
		],
	},
	{
		id: "simFixes",
		key: "simFixes",
		core: true,
		name: "Game Sim Fixes",
		description:
			"Small fixes to how ratings work in the game simulation: offensive IQ steers players away from mid-range jumpers instead of making them miss more, better post scorers and mid-range shooters are more efficient instead of just shooting more, strong and durable players get hurt a little less, the trailing team's comeback boost is smaller, the stronger team's edge in a game is trimmed a little (so the spread of team records is NBA-like), and with Expanded Ratings perimeter and interior defense (not defensive IQ) decide who fouls and the synergy skill cutoffs match the expanded ratings. League averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "positionalComposites",
		key: "positionalComposites",
		core: true,
		name: "Position-Aware Team Ratings",
		description:
			"In the game simulation, each player on the court counts by his role for the team's ratings: the biggest players for rim protection, blocks and rebounding, the ball handlers for ball handling, the smaller players for perimeter defense (instead of a plain 5-man average, where a guard's height protected the rim as much as a center's). League averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "realisticRotations",
		key: "realisticRotations",
		core: true,
		name: "Realistic Rotations",
		description:
			"Coaches plan each player's minutes at tip-off (by his value, minutes restrictions, back-to-backs; a tighter 8-man rotation with stars playing 38-42 minutes in the playoffs) and sub to stay on plan, sit players in foul trouble by NBA rules of thumb (2 fouls in the 1st quarter, 3 in the first half, 4 in the 3rd quarter, 5 until the closing minutes), close tight games with their best five, and empty the bench by value in blowouts. League minutes stay the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "coachSystems",
		key: "coachSystems",
		core: true,
		name: "Coaching Systems",
		description:
			"Head coaches run an offense system (Motion, Pace & Space, Heliocentric PnR, Post, Isolation, Princeton, Seven Seconds or Less) and a defense system (Switch Everything, Drop Coverage, Blitz, Pack the Paint, Zone, Full-Court Press) that change how their team plays: shot mix, pace, transition, usage, turnovers forced, fouls, the offensive glass, rotations and late-game management. Rosters fit systems better or worse, new systems take part of a season to install, coaches adapt, and reputation, hot seats and coaching trees drive the coaching market. League averages stay the same. Needs Coaching Staff.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "coachDecisions",
		key: "coachDecisions",
		core: true,
		name: "Coach Decisions",
		description:
			"Head coaches make the game-to-game calls from two new ratings (Game Prep and Player Management) and their style: who starts (young players, veterans or the best system fit), roles earned and lost on recent form, development minutes on rebuilding teams, promised roles, loyalty to slumping veterans, rest nights for older stars, injury replacements, big or small lineups against the opponent, a defensive stopper on the opponent's best scorer, more minutes for the players who attack the opponent's weaknesses, foul-trouble rules, the closing lineup, halftime and between-game changes in the playoffs. On your team you choose what the coach decides (starters, rotation order, minutes, matchup changes) on the Roster page. League minutes and totals stay the same. Needs Coaching Systems and Realistic Rotations.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "spacingCreation",
		key: "spacingCreation",
		core: true,
		name: "Spacing & Shot Creation",
		description:
			"Floor spacing and who creates the shot. The three-point threat of the four teammates around a driver makes drives more likely and easier to finish, and two or more non-shooters on the floor cramp the paint. Each shot has a creator (a ball handler, by dribbling, passing and offensive IQ) picked before the shooter: three-pointers are mostly assisted, shots at the rim about 60% and post-ups and mid-range jumpers about 40%, and better passers set up easier shots. League averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "matchupDefense",
		key: "matchupDefense",
		core: true,
		name: "Matchup Defense",
		description:
			"At each substitution, defenders are matched to the opponents by threat and fit (perimeter defenders on guards and wings, interior defenders on bigs). A shot is defended partly by the player guarding the shooter and partly by the team (help defense), so weak defenders get attacked, and size and speed mismatches lead to more post-ups and drives. Switching coaches and versatile defenders limit mismatches, drop coverage gives up pull-up jumpers. League averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "smartEndgame",
		key: "smartEndgame",
		core: true,
		name: "End-of-Game Intelligence",
		description:
			"Coaches manage the end of games: a timeout to stop an opponent's 10-0 run (each team has five extra timeouts for that, quick-trigger coaches use them sooner), offense and defense substitutions in the last minute of a close game, intentional fouls on the worst free throw shooter on the floor, a foul when up 3 with a few seconds left, holding for the last shot and 2-for-1s in every possession model, and the last timeout saved for when it matters. With Coaching Systems, better game managers do these more reliably.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "scheduleLoad",
		key: "scheduleLoad",
		core: true,
		name: "Load, Fatigue & Venue",
		description:
			"Tired players fade faster (the fatigue penalty steepens as energy runs low) and get hurt more often (the league injury rate stays the same), the third game in four nights wears teams down like a back-to-back, and home court is split into a base part, the crowd (bigger with a hyped team and in the playoffs) and a small referee lean (the home team gets about 3% more free throws), plus travel for the visitors. The league home win percentage stays the same on average.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "scheduleLoadRefVariance",
				core: true,
				name: "Referee Crews",
				description:
					"Each game's referees call it a little tighter or looser than average (about ±7% fouls).",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "realisticTurnovers",
		key: "realisticTurnovers",
		core: true,
		name: "Realistic Turnovers",
		description:
			"Fewer turnovers, closer to the modern NBA (about 14.5 per team game instead of about 16.5 with the other new-league settings): live-ball and dead-ball turnovers both go down, the share of them that are steals goes up so steals stay the same, and the extra possessions end in shots. Points go up by about 2 per team game, pace and the other averages stay about the same.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "realisticPlayTypes",
		key: "realisticPlayTypes",
		core: true,
		name: "Realistic Play Types",
		description:
			"Moves the sim's play-type mix toward the modern NBA: fewer post-ups (more drives and pull-ups instead), more pick-and-roll and isolation possessions created by ball handlers, more putbacks by the offensive rebounder and a little more transition. League totals (points, pace, shooting, turnovers, rebounds) stay about the same. Needs the Realistic Possession Model and Spacing & Shot Creation.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "offEmphasis",
		key: "featureOffEmphasis",
		core: true,
		name: "Offensive Emphasis",
		description:
			"Each team leans its offense toward some play types (pick-and-roll, isolation, post-ups, spot-up shooting, transition, inside vs outside) with presets like Five-out, Pace and space, Post-centric, Heliocentric star and Motion. The head coach sets it from his system and the roster unless you take over (Offense tab of Coaching Staff). Fitting the roster helps a little, a mismatch hurts a little. Needs Realistic Play Types.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "starClutchCal",
		key: "starClutchCal",
		core: true,
		name: "Star & Clutch Calibration",
		description:
			"Two sim calibrations from multi-season test leagues. Defensive attention scales with how much of his team's offense a player carries: the more of the shots he would take, the tougher they get, and the help leaves his teammates a little more open (team scoring stays the same), so superstar PER and BPM stay in the NBA's range. In clutch time (last 5 minutes, within 5) defenses tighten and stars take over, so close-game records and clutch plus/minus stay in the NBA's range. Needs Matchup Defense.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "shotShareModel",
		key: "shotShareModel",
		core: true,
		name: "Shot Share Model",
		description:
			"Who takes the shots, closer to the NBA: each five has a 1st, 2nd and 3rd option (late-clock bailouts for the 1st, more catch-and-shoot for role players), a scorer's share is set against his five (a middling scorer among role players doesn't dominate, five scorers spread it) with a softer floor for non-scorers, the offense feeds a hot hand and hunts the weakest matchup, elite defenders take shots away from their man, non-shooters get sagged off and pass up open threes, late in the shot clock the ball goes to the best creator, stars get doubled above a share threshold and kick it to the open man, diva stars and competitors in close games take a little more, and a gentle season correction pulls back a player whose share runs far above his role. Each player on your team has a game plan (More shots, Normal, Fewer shots) next to his playing time; AI coaches set their own. The player page shows each player's shot diet (where his shots came from). League totals stay about the same. Needs Matchup Defense.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "shotProfiles",
		key: "featureShotProfiles",
		name: "Shot Profiles & Defensive Schemes",
		description:
			"Each player gets a shot profile on top of his More/Fewer shots plan (Normal, Hunt threes, Attack the rim, Stay out of the post, Mid-range green light): bounded tilts (at most ±30%) on the kinds of shots he takes, with a small make penalty when it goes against his ratings. Set it next to the shots plan on the Roster page; AI coaches pick from ratings. Each team also plays a defensive scheme (Standard, Drop, ICE, Blitz / hedge, Zone, Run them off the line) that shapes the opponent's shot mix, a few makes, turnovers and rebounding; set it on the Offense tab of Coaching Staff or leave it to the coach, who picks from the roster.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "advStats",
		key: "advStats",
		core: true,
		name: "Advanced Tracking Stats",
		description:
			"The game sim records tracking-style stats as it plays (it never changes a result): play types (pick-and-roll ball handler and roll man, isolation, post-up, spot-up, cut, off screens, handoff, transition, putback) with possessions, points per possession and frequency, defended FG% and rim protection, 2PT and 3PT contests, on/off net rating, five-man lineups, assisted and unassisted makes by zone, catch-and-shoot vs pull-up threes and clutch stats. Shown on Player Stats (Play Types, Shooting Splits, Defense, On/Off, Clutch), the player page and the Lineups page. Off: nothing is recorded or stored.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "shotZones",
		key: "shotZones",
		name: "Shot Zones",
		description:
			"Every shot gets a sub-zone: at the rim a dunk, layup or cut, mid-range a short shot or floater (4-14 ft, more for small, quick players with a good floater) or a long two, threes from the corner (more for catch-and-shoot role players who don't handle the ball much) or above the break. Corner threes, dunks and cuts go in a little more often, calibrated so league totals stay the same. Each shot also gets an expected FG% (xFG) from its zone, the defense, an assist and spacing. The player page shows a shot chart by zone vs the league and his position, and his shot quality (xFG% vs actual FG%). Needs Advanced Tracking Stats for the chart. Off: no change to the game.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "advCareer",
		key: "advCareerTracking",
		core: true,
		name: "Keep Career Tracking for Retired Players",
		description:
			"Advanced Tracking Stats: when a player retires, all of his tracking stats are kept as one career total (regular season and playoffs), and his season-by-season tracking is removed. Off: a retired player keeps the tracking of his last 3 seasons only, and his career tracking covers just those. Turning it on also folds the seasons retired players still have into their career totals. Active players always keep every season.",
		// On in existing leagues too: no game changes, and a retired player keeps more tracking in less space than with the trim
		default: true,
		sports: BBGM,
	},
	{
		id: "seasonOdds",
		college: false,
		key: "featureSeasonOdds",
		name: "Season Odds",
		description:
			"Monte Carlo playoff, seed and title odds (Standings, Power Rankings), award race odds and the draft lottery what-if simulator. When off, none of it is computed.",
		default: true,
		sports: BBGM,
	},
	{
		id: "archetypes",
		key: "featureArchetypes",
		name: "Archetypes",
		description:
			"A 2K-style archetype for every player, derived from his ratings and saved each preseason: player page, Draft Scouting, Advanced Player Search, Roster composition, the Archetypes page and archetype targets in the ratings regenerator.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "archetypeLabelSource",
				name: "Archetype Label Source",
				description:
					"Which name a real player's archetype shows. NBA 2K's own archetype is known for the real players in your 2K list (current players in the 2026 and 2027 seasons, all-time players in the season they were matched to); everyone else, and every random or fictional player, always shows the game's archetype. 2K labels when known: those players show 2K's name as their label. Show both: the game's archetype with 2K's name as a small second line.",
				type: "string",
				values: [
					{ key: "game", value: "Game archetypes" },
					{ key: "twoK", value: "2K labels when known" },
					{ key: "both", value: "Show both" },
				],
				default: "game",
			},
		],
	},
	{
		id: "improvedPositions",
		key: "improvedPositions",
		core: true,
		name: "Improved positions",
		description:
			"Positions (PG, G, SG, GF, SF, F, PF, FC, C) from two axes, size and ball skills, instead of one line: tall playmakers become F, GF or FC rather than C, small bigs PF or F. A player keeps his position unless his ratings clearly move him to another one, and positions change only when players develop (preseason) or are created. Overall shares stay about the same. Off: the original formula.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "generationPresets",
		key: "featureGenerationPresets",
		name: "Generation Presets",
		description:
			"An era for newly generated players (new leagues' random players and every draft class): Balanced is the normal generator; Guard-heavy, Big-man, Shooting and Athletic eras tilt which player types are drawn within each height band and shift their ratings toward that era's style, with each player's overall kept the same, so the league's talent level doesn't change, only what it looks like. Real players are never changed. Existing players keep their ratings; a new preset affects players generated from then on.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "generationPreset",
				name: "Generation Preset",
				description:
					"The era new players are generated for. Balanced: the normal generator.",
				type: "string",
				default: "balanced",
				values: [
					{ key: "balanced", value: "Balanced" },
					{ key: "guard", value: "Guard-heavy era" },
					{ key: "big", value: "Big-man era" },
					{ key: "shooting", value: "Shooting era" },
					{ key: "athletic", value: "Athletic era" },
				],
			},
		],
	},
	{
		id: "forkFaces",
		key: "featureForkFaces",
		core: true,
		name: "New Face Styles",
		description:
			"New male players' (and staff's) faces use the fork's style catalogue: fades, waves, twists, locs, braids, beards and stubble, plus the fork's heads, eyes, brows, noses, ears, lines and accessories. Hair is picked to fit the hair texture and age, with common, uncommon and rare styles and a few dyed heads; older coaches and GMs have a few looks of their own. Players out with a nose or facial injury wear a nose bandage on the player page (not stored). Seeded from the face, so no game randomness. Existing faces and faces you edit are never changed. See Tools → Face Style Gallery; every style can be picked in Customize Player.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "faceExpressions",
				name: "Expressions",
				description:
					"The player page draws a subtle expression for the moment: a grimace while he's injured, a smile after an award this season or a five-game winning streak. Drawn only, never saved to his face.",
				type: "bool",
				default: false,
			},
		],
	},
	{
		id: "faceAging",
		key: "featureFaceAging",
		core: true,
		name: "Face Aging",
		description:
			"Generated faces age with the players, once a season at the preseason: rookies look young (no lines, little facial hair), beards grow in over the early 20s, hair greys and may thin or recede from the late 20s, lines appear after about 30 (sooner with heavy minutes) and faces fill out a little. Seeded from the player, so it's the same every time and never changes a game or league result. Faces edited in Customize Player stay as they are unless that player's \"Allow aging\" box is ticked. Players with an image URL are untouched. The player page shows a then-and-now and his face in past seasons.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "faceAgingSpeed",
				name: "Face Aging Speed",
				description: "How quickly and how strongly faces age.",
				type: "string",
				values: [
					{ key: "subtle", value: "Subtle" },
					{ key: "normal", value: "Normal" },
					{ key: "strong", value: "Strong" },
				],
				default: "normal",
			},
			{
				key: "faceAgingHairLoss",
				name: "Allow Hair Loss",
				description:
					"Some players' hairlines recede, thin or go bald with age (a per-player tendency); the rest keep their hair.",
				type: "bool",
				default: true,
			},
			{
				key: "faceAgingGraying",
				name: "Allow Graying",
				description:
					"Hair and beards grey gradually from the mid-30s, each player at his own age and pace.",
				type: "bool",
				default: true,
			},
			{
				key: "faceAgingRetired",
				name: "Age Retired Players",
				description:
					"Keep aging retired players' faces each season too (slower preseason in long leagues): a little greyer and fuller every year, and glasses become more likely.",
				type: "bool",
				default: false,
			},
			{
				key: "faceAgingStyleEvents",
				name: "Style Events",
				description:
					"Now and then a player changes his hairstyle or beard (usually to a nearby style, back to his signature look, rarely shaving his head), adopts or drops a headband, wears goggles after an eye injury and glasses after retirement. Coaches and GMs change styles too. Seeded from the player, never for faces you edited.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "twoKBadges",
		key: "featureTwoKBadges",
		name: "2K Badge Effects in Sim",
		description:
			"The 2K badges every player shows (tiered Bronze to Legend in seven categories, at most 6 a player) also act in the game sim: small, bounded effects on top of the skills (Catch & Shoot on assisted threes, Clamps on the man he guards, Rim Protector at the rim, Boxout Beast on the glass, Interceptor on steals, ...), calibrated so league averages stay the same. Off: badges are shown but don't change the game.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "contractOptions",
		college: false,
		key: "contractOptions",
		core: true,
		name: "Contract Options & Guarantees",
		description:
			"Contracts can have a player or team option on their final season, and later seasons can be partially guaranteed, which lowers what a team owes if it releases the player. Players decide on their options based on mood and market value, and teams decide on team options, at the start of the re-signing phase.",
		default: false,
		defaultNewLeague: true,
		existing: true,
	},
	{
		id: "contractExtensions",
		college: false,
		key: "contractExtensions",
		core: true,
		name: "In-Season Contract Extensions",
		description:
			"Players in the last two seasons of their contracts can be extended during the preseason and regular season. AI teams extend some of their own players too.",
		default: false,
		defaultNewLeague: true,
		existing: true,
	},
	{
		id: "tradeRequests",
		college: false,
		key: "tradeRequests",
		name: "Trade Requests",
		description:
			"Very unhappy good players on AI-controlled or user teams can publicly ask to be traded, which lowers their trade value until they are traded or their mood improves.",
		default: false,
		defaultNewLeague: true,
		existing: true,
	},
	{
		id: "holdouts",
		college: false,
		key: "featureHoldouts",
		name: "Holdouts",
		description:
			"Very unhappy players paid well under their market value can hold out before the regular season and miss a few games.",
		default: false,
		defaultNewLeague: true,
		options: [
			{
				key: "holdoutFrequency",
				name: "Holdout Frequency",
				description:
					"How often unhappy players hold out, relative to the default (1).",
				type: "float",
				default: 1,
				min: 0,
				existing: true,
			},
		],
	},
	{
		id: "competitiveBalance",
		key: "competitiveBalance",
		core: true,
		name: "Competitive Balance",
		description:
			"AI front offices respect the luxury tax like NBA teams do, so superteams don't keep piling up talent: an AI team doesn't use a salary cap exception to sign a free agent that would take it into the luxury tax, and an AI team already in the tax only re-signs its two best players into it (three without this). Your team's moves aren't affected, and nothing in the game sim changes.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "parityBalance",
		key: "featureParityBalance",
		name: "League Parity",
		description:
			"AI front offices stop concentrating talent on a few teams: stars on losing teams aren't twice as quick to refuse to re-sign as stars on winning teams are to stay, an AI team already in the luxury tax only re-signs its best player into it, and AI-to-AI trades can't make the better team much better (2+ team ovr points). Your team's moves aren't affected, and nothing in the game sim changes.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "aiRosterBalance",
		college: false,
		key: "featureAiRosterBalance",
		core: true,
		name: "AI Roster Balance",
		description:
			"AI teams keep their rosters balanced by position when they sign free agents, fill out the roster and cut players (at least 2 bigs and 3 guards, no more than about 7 of either), and a team down to fewer than 8 healthy players signs a cheap free agent on a minimum deal (a hardship signing), allowed up to 2 over the maximum roster and released when the team is healthy again unless there is room for him.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "capExceptions",
		key: "featureCapExceptions",
		core: true,
		name: "Salary Cap Exceptions",
		description:
			"With a soft cap, a team over the cap can sign one free agent a season with each salary cap exception it has: the mid-level exception (9.1% of the cap, up to 4 years; a smaller taxpayer one, 3.7% and 2 years, near the luxury tax), the bi-annual exception (3.3%, 2 years, every other season) and, for teams that used cap space, the room exception (5.7%, 3 years). They are used automatically when a signing only fits that way, by AI teams too. Off: over the cap, only minimum contracts. No effect with a hard cap or no cap.",
		default: false,
		defaultNewLeague: true,
		options: [
			{
				key: "capExceptionsRepeaterTax",
				name: "Repeater Luxury Tax",
				description:
					"A team that paid the luxury tax in at least 3 of the previous 4 seasons pays it at 5/3 of the normal rate (2.5 instead of 1.5 per dollar over the line).",
				type: "bool",
				default: false,
			},
			{
				key: "capExceptionsStretch",
				name: "Stretch Provision",
				description:
					"When releasing a player, what is owed after the current season can be spread evenly over twice the remaining seasons plus one. AI teams over the luxury tax do it too.",
				type: "bool",
				default: false,
			},
		],
	},
	{
		id: "faRealism",
		college: false,
		key: "featureFaRealism",
		name: "Realistic Free Agency",
		description:
			"Free agency works like the NBA's: over-the-cap teams bid with Bird rights and exceptions so stars get paid (25-35 near-max deals a season instead of 0-2), every day each AI team that wants a free agent makes him an offer and he picks the best one by money and mood (contender, market, facilities), AI teams pay the same mood price you do and pay for the options and guarantees they ask for, contracts get shorter with age (no 5-year deals at 37), AI teams keep most of their own stars, nobody waits out free agency for a bargain (willingness stops rising after about 12 days, good players hold their price), and AI rosters are cut to the maximum before the preseason. The options below add NBA contract rules on top. Off: stock free agency.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "faCapHolds",
				name: "Cap Holds & Bird Rights",
				description:
					"Your unsigned players keep a cap hold in your payroll through re-signing and free agency until you re-sign or renounce them, and re-signing over the cap depends on his Bird rights: Full Bird (3+ seasons with you) up to the max, Early Bird (2) up to 175% of his old salary, Non-Bird (0-1) up to 120%.",
				type: "bool",
				default: true,
			},
			{
				key: "faRfa",
				name: "Restricted Free Agency",
				description:
					"A player coming off his rookie contract can get a qualifying offer: he becomes a restricted free agent, and his team can match any offer sheet he signs (2 days to decide). Unsigned at the end of free agency, he takes the qualifying offer.",
				type: "bool",
				default: true,
			},
			{
				key: "faTieredMax",
				name: "Tiered Max & Supermax",
				description:
					"The max contract depends on years in the league: 75% of the league max with 0-6 seasons, 90% with 7-9, the full max with 10+. A player re-signing or extending with his team after an All-League, MVP or DPOY season (supermax) or a rookie-deal player with one (Rose rule) can get the next tier up.",
				type: "bool",
				default: true,
			},
			{
				key: "faTwoWay",
				name: "Two-Way Contracts",
				description:
					"Each team has extra roster spots for two-way players: young players on a minimum one or two season deal that doesn't count against the cap or the roster maximum, limited to a number of regular season games and no playoffs. They can be converted to a standard contract.",
				type: "bool",
				default: true,
			},
			{
				key: "faTwoWaySlots",
				name: "Two-Way Spots",
				description: "Two-way contracts a team can have.",
				type: "int",
				default: 3,
				min: 0,
				max: 5,
			},
			{
				key: "faTwoWayGames",
				name: "Two-Way Game Limit",
				description:
					"Regular season games a two-way player can play in, for an 82-game season (scaled to the season length).",
				type: "int",
				default: 50,
				min: 0,
			},
			{
				key: "faBuyouts",
				name: "Buyout Market",
				description:
					"After the trade deadline, AI rebuilding teams buy out declining veterans (the player gives back part of what he's owed), and contenders sign them for the minimum.",
				type: "bool",
				default: true,
			},
			{
				key: "faAgents",
				name: "Agent Personalities",
				description:
					"Every player's agent is a hard-liner (asks a bit more, comes down slowly, waits for more offers), balanced, or a quick closer (takes the first fair offer). Shown in negotiations.",
				type: "bool",
				default: true,
			},
			{
				key: "faOffers",
				name: "Competing Offers",
				description:
					"The offers AI teams make to free agents are shown (Free Agents, negotiation and the Free Agent Offers page), and a free agent with a better offer elsewhere wants you to beat it.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "capSheet",
		college: false,
		key: "featureCapSheet",
		name: "Cap Sheet",
		description:
			"A Cap Sheet page for every team: five seasons of contracts with options, guarantees and extensions, dead money from released players, cap holds, salary cap exceptions left, the cap, tax and apron lines, and what-ifs (decline an option, release or stretch a player).",
		default: true,
	},
	{
		id: "tradeExplain",
		college: false,
		key: "featureTradeExplain",
		name: "Trade Explanations",
		description:
			'The "Why?" link on the Trade page that lists the terms behind the AI\'s answer.',
		default: true,
	},
	{
		id: "aiNeedTrades",
		college: false,
		key: "aiTradesNeedBased",
		core: true,
		name: "Need-Based AI-to-AI Trades",
		description:
			"Many AI-to-AI trades are driven by team needs: contenders buy veterans before the trade deadline, rebuilding teams sell veterans for picks and young players, and teams over the tax dump salary into cap space. The reason is written into the trade's transaction text. When off, AI teams only make the classic random value-for-value trades.",
		default: false,
		defaultNewLeague: true,
		existing: true,
	},
	{
		id: "realisticEconomy",
		college: false,
		key: "featureRealisticEconomy",
		core: true,
		name: "Realistic AI Economy",
		description:
			"AI teams keep their money and trades closer to real life: random AI-to-AI trades must be roughly fair for both teams (not just the one being asked), in leagues without a salary cap a team over the luxury tax can't take back much more salary than it sends out (125% + $100k), and teams sitting on large cash reserves spend more on their budget items (within the front office envelope when Front Office Budget is on) and pay out owner distributions, so cash stays in a realistic band. When off, the stock BBGM behaviour.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "aiTradeOffers",
		college: false,
		key: "featureAiTradeOffers",
		name: "AI Trade Offers To You",
		description:
			"AI teams send you trade offers during the season (until the trade deadline) and the offseason, for players on your trading block or any players/picks that fit their needs. They replace Trade Proposals with a Trade Offers inbox (accept, negotiate, decline, request offers), with an notification for each new offer.",
		default: false,
		defaultNewLeague: true,
		options: [
			{
				key: "aiTradeOffersFrequency",
				name: "AI Trade Offers Frequency",
				description:
					"Roughly the number of offers per 10 games (default 1, 0 means none).",
				type: "float",
				default: 1,
				min: 0,
				existing: true,
			},
			{
				key: "aiTradeOffersExpiration",
				name: "AI Trade Offers Expiration",
				description:
					"Offers expire after this many days (your games in the regular season, days of free agency). They also expire when the phase changes, when the AI team loses a player or when a player/pick in the offer moves.",
				type: "int",
				default: 15,
				min: 1,
			},
		],
	},
	{
		id: "tradeMarket",
		college: false,
		key: "featureTradeMarket",
		name: "Trade Market",
		description:
			"Which players each AI team is willing to move, with an asking-price hint (Trade Market page and links).",
		default: true,
	},
	{
		id: "rumors",
		key: "featureRumors",
		core: true,
		name: "Rumors",
		description:
			"A rumor mill built from what AI teams are actually planning: who is on the block, which teams are calling about whom, unhappy players, extension talks, where free agents are leaning, coaches and GMs on the hot seat, draft targets. Each rumor has a confidence and is later marked confirmed or didn't happen (Rumors tab of Transactions, dashboard card, newspaper). It never changes what AI teams do.",
		default: false,
		defaultNewLeague: true,
		options: [
			{
				key: "rumorsNotify",
				name: "Rumor Notifications",
				description:
					"Show a notification when a new rumor involves your team or one of your players.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "threeTeamTrades",
		college: false,
		key: "featureThreeTeamTrades",
		name: "Three-Team Trades",
		description: "The 3-team trade page and the link from the Trade page.",
		default: true,
	},
	{
		id: "tradeRestrictions",
		college: false,
		key: "featureTradeRestrictions",
		name: "Trade Restrictions",
		description:
			"NBA-style limits on flipping players: a player traded during the season can't be traded again for about 6 games (7% of the season), and one traded in the offseason not until the next phase; a team can't reacquire a player it traded away within the past year; and free agents can't be traded for about 27 games after signing (33% of the season, 40% for a re-signing with a raise of more than 20%). When off, the stock rule: signed players are untradable for 14 games, traded players right away.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "tradeNegotiation",
		college: false,
		key: "featureTradeNegotiation",
		name: "Trade Negotiation",
		description:
			"When an AI team turns down your trade, it answers with up to two concrete counter-offers (what it would want added, or what it would give back less of). Each AI GM has patience: repeated lowball offers use it up and the team stops taking your calls for a few days. Patience is shown on the Trade page.",
		default: true,
	},
	{
		id: "tradeDeadlineDay",
		college: false,
		key: "featureTradeDeadlineDay",
		name: "Trade Deadline Day",
		description:
			"The trade deadline is an event: a news feed recap of every deal made in deadline week, with the biggest winners and losers by the AI's own trade values, and a notification when the deadline passes.",
		default: true,
	},
	{
		id: "signAndTrade",
		college: false,
		key: "featureSignAndTrade",
		name: "Sign-and-Trade",
		description:
			"In the re-signing phase and free agency, re-sign one of your own free agents at a contract he accepts and trade him right away. For salary matching his outgoing salary counts as the larger of his previous salary and half his new one (base year compensation).",
		default: true,
	},
	{
		id: "tradeValueChart",
		college: false,
		key: "featureTradeValueChart",
		name: "Trade Value Chart",
		description:
			"A league page ranking every player and draft pick by the trade value a chosen AI team puts on it, with the same terms as the Why? explanations.",
		default: true,
	},
	{
		id: "tradeExceptions",
		college: false,
		key: "featureTradeExceptions",
		name: "Trade Exceptions",
		description:
			"With a soft cap, a team that sends out more salary than it takes back in a trade keeps a traded player exception for the difference, good for one year: later it can take in a player whose salary fits the exception without matching salaries. AI teams use them too.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "aiUntouchables",
		college: false,
		key: "featureAiUntouchables",
		name: "AI Untouchables",
		description:
			"Each AI team marks up to two franchise players as untouchable, with a reason (a young star, the best player on a contender): it only trades them when overwhelmed, asking about twice their usual trade value. Shown on the Trade page, Trade Market and Trade Value Chart.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "draftPickConditions",
		college: false,
		key: "featureDraftPickConditions",
		core: true,
		name: "Draft Pick Protections & Swaps",
		description:
			"NBA-style conditions on traded draft picks: top-N protections that roll over to the next year (or convert to a 2nd round pick, or vanish), and pick swap rights. Resolved when the draft order is set. The AI values them and may offer protections in counter offers.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "coachingStaff",
		key: "coachingStaff",
		core: true,
		name: "Coaching Staff",
		description:
			"Every team has a real coaching staff (head coach plus player development, offense and defense assistants) with ratings, styles and contracts, instead of the coaching budget slider. Their salaries are paid as coaching expenses, and the staff's development ability replaces the coaching budget's effect on player progression. Turning it on in an existing league generates staffs for every team.",
		default: true,
		sports: BBGM,
		existing: true,
	},
	{
		id: "coachExecAwards",
		key: "featureCoachExecAwards",
		core: true,
		name: "Coach & Executive of the Year",
		description:
			"Coach of the Year and Executive of the Year are built-in awards, given with the other awards after the playoffs and scored by formulas you can edit in Award Settings. They show in Award Races (with odds), Award History and the season's History page. Coach of the Year needs the coaching staff; Executive of the Year goes to an AI team's general manager or to you, and isn't given in college leagues.",
		default: true,
		sports: BBGM,
	},
	{
		id: "gmPersonalities",
		college: false,
		key: "featureGmPersonalities",
		core: true,
		name: "AI GM Personalities",
		description:
			"Every AI team has a general manager with a name, a face and fixed leanings (win-now or patient, analytics or old-school, risk, luxury tax, draft picks, how often he trades, loyalty, free agency and draft approach) that shift its trades, signings, re-signings, draft picks, team strategy and coach hires a little. GMs are fired after sustained failure against expectations and replaced through a GM carousel (Front Offices tab of League History, team pages, news). Your team has no GM unless you're in spectator mode or auto play.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "gmFinance",
		college: false,
		key: "featureGmFinance",
		core: true,
		name: "AI GM Finance Styles",
		description:
			"Each AI general manager has a finance style (spendthrift, frugal, analytics-first, player development, facilities builder or balanced) that decides how he runs the team's money within the owner's budget: department budget levels, ticket prices, luxury tax willingness in re-signing and free agency, arena and facilities projects and commercial deal style. The owner's type wins where they disagree. Shown on Front Offices and in GM hiring news. Needs budget.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "collegeStats",
		college: false,
		key: "featureCollegeStats",
		name: "College & Overseas Stats",
		description:
			"College and overseas stats and honors for draft prospects (College stats button and the all-classes button in Draft Scouting).",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "generateCollegeStats",
				name: "Generate Pre-Draft Stats Automatically",
				description:
					"Generate college (or overseas) stats and honors for every new draft class, at league creation and each season, and for imported prospects who have none. They show on player pages and never count as pro stats.",
				type: "bool",
				default: false,
				existing: true,
			},
		],
	},
	{
		id: "collegeSeason",
		college: false,
		key: "featureCollegeSeason",
		core: true,
		name: "College Season & March Madness",
		description:
			"With college stats, a light college season for each draft class's draft year: conference standings, AP Top 25, conference tournaments and the 68-team NCAA tournament, with prospects' teams, tournament games and honors on their pre-draft record (Draft Scouting → College/Overseas tab).",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "preDraftPaths",
		college: false,
		key: "featurePreDraftPaths",
		core: true,
		name: "More Pre-Draft Paths",
		description:
			"With college stats, more ways to the draft in generated pre-draft careers: transfers that follow coaching changes (each noted with when and why), a pro pathway program that a few elite high school prospects a year join instead of college, and overseas leagues in top, mid and development tiers that prospects climb as they improve. Only new pre-draft stats use it: stats already generated stay as they are.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "draftClassShapes",
		college: false,
		key: "featureDraftClassShapes",
		core: true,
		name: "Draft Class Shapes",
		description:
			"Every draft class the game generates gets a shape (a deep class, a top-heavy one, a weak one, a generational talent, a guard-heavy or big man class, an international class, a high-upside class...) that reshapes its talent, positions, ages and origins within realistic bounds, shown on Draft Scouting. Balanced so the average class is as good as before. Imported and uploaded classes are never reshaped.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "realComps",
		college: false,
		key: "featureRealComps",
		core: true,
		name: "Real Player Comps",
		description:
			"Each draft prospect gets the 3 real NBA players whose real young seasons look most like his ratings as your scouts see them (\"Plays like: Name (2003-04, age 20), close\"), with what each became. Shown on the prospect's player page, Draft Scouting and the Draft Board. Only real players and their real seasons are used; nothing shows if the real player data can't be loaded.",
		default: true,
		sports: BBGM,
	},
	{
		id: "ratingsRegenerator",
		college: false,
		key: "featureRatingsRegenerator",
		name: "Ratings Regenerator",
		description:
			"Regenerate ratings in Draft Scouting (one class or all classes) and Regenerate build in Customize Player.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "rerandomizeDraftClassRatings",
				name: "Re-randomize New Draft Classes",
				description:
					'Run every newly created draft class through Regenerate ratings (with the settings saved with "Save as league default"). Seeded from the league and the class year; drafted players are never touched.',
				type: "bool",
				default: false,
				existing: true,
			},
		],
	},
	{
		id: "scoutingSystem",
		college: false,
		key: "scoutingSystem",
		core: true,
		name: "Scouting System",
		description:
			"Your scouting budget gives you scouting points every season to spend on individual draft prospects (assign a scout or attend a workout) on the Draft Scouting page. Each one narrows how far off your view of that prospect's ratings can be and gives a scout report with confidence ranges.",
		default: false,
		defaultNewLeague: true,
		existing: true,
	},
	{
		id: "draftBoard",
		college: false,
		key: "featureDraftBoard",
		name: "Draft Board",
		description:
			"Your own prospect ranking with tiers and notes (Draft Board page), and the draft-day trade window on the Draft page.",
		default: true,
		options: [
			{
				key: "draftBoardAutoDraft",
				name: "Auto Draft From My Board",
				description:
					"When auto drafting for you, pick the top-ranked available prospect on your board.",
				type: "bool",
				default: true,
				existing: true,
			},
		],
	},
	{
		id: "frozenDraftRanks",
		college: false,
		key: "featureFrozenDraftRanks",
		core: true,
		name: "Frozen Pre-draft Ranks",
		description:
			"Each prospect's rank is frozen when the draft starts (your scouts' list and the consensus board), so it no longer moves as players are picked: the Draft page shows his pre-draft rank next to a separate Best available order, and drafted players show the pick they went at next to their pre-draft rank (steals and reaches). Off: ranks are counted among the players still on the board.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "aiDraftNeeds",
		college: false,
		key: "featureAiDraftNeeds",
		core: true,
		name: "AI Drafts by Need",
		description:
			"AI teams add a small need (guard, wing, big) and strategy (contenders want players who are ready, rebuilding teams want ceiling) adjustment to their draft picks.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "mockDraft",
		college: false,
		key: "featureMockDraft",
		core: true,
		name: "Mock Draft",
		description:
			"A two-round mock draft of the current class on Draft Scouting, on the scouts' consensus (the media's consensus big board, else your scouts' list; never the true order or the AI teams' private boards), with each team picking by its own needs and strategy in its real pick order, and a track record of how the mock did in past drafts. Simulated pro careers for prospects (peak ovr, star/starter/bust odds), also on the prospect's player page.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "draftNightTrades",
		college: false,
		key: "featureDraftNightTrades",
		core: true,
		name: "Draft-Night Trades",
		description:
			"Picks move during the draft. A pick value chart for every pick of this draft (built from this class's prospects, so a deep or shallow class shifts it) on the Draft page. Now and then an AI team trades up for a prospect it wants with a team happy to move down, paying with later picks (news items). When you're on the clock or close to it, AI teams may offer to trade up into your pick or down out of theirs, and you can shop your pick for offers. Every deal is valued like any other trade.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "undraftedSignings",
		college: false,
		key: "featureUndraftedSignings",
		core: true,
		name: "Undrafted Free Agent Signings",
		description:
			"Right after the draft, AI teams with an open roster spot sign one of the best undrafted prospects (by their own scouts' read) to a one-season minimum deal, a training camp invite. At most 8 a summer; the rest become free agents in the re-signing phase as before.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "lotteryNight",
		college: false,
		key: "featureLotteryNight",
		core: true,
		name: "Draft Lottery Night & Combine",
		description:
			"The draft lottery as a lottery night: picks revealed from the last lottery pick up to No. 1 with the odds going in, jumps and falls, team reactions and a winners and losers recap (and news). A draft combine after the playoffs: measurements, athletic testing and shooting drills for every prospect (a Combine tab on Draft Scouting and on the prospect's College/Overseas page). Combine results narrow the scouting report's athleticism and size grades and give AI teams a small, class-neutral nudge for big over/under-performers.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "preDraftMedicals",
		college: false,
		key: "featurePreDraftMedicals",
		core: true,
		name: "Pre-Draft Injuries & Combine Medicals",
		description:
			"Generated pre-draft careers include injuries (most prospects are clean, some miss a few games, a few have a major injury like a knee reconstruction or a medical redshirt), more often for players with low durability, with games played to match. At the combine every invited prospect gets a medical grade (Clean, Minor concerns or Red flag) from his injury history and durability, read by your medical staff (a better scouting and medical budget means a more accurate read) and stored with his combine results. AI teams mark red flags down a little on draft night, and a player who had a major injury before the draft is a little more likely to get hurt in his first two pro seasons.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "draftStash",
		college: false,
		key: "featureDraftStash",
		core: true,
		name: "Draft-and-Stash",
		description:
			"Draft a prospect whose last season before the draft was with a club overseas and keep his rights while he keeps playing there: no roster spot and no salary, an overseas season added to his record each year, development like any player. Bring him over in a later offseason (rookie scale inside a year of the draft, otherwise a market contract, plus a buyout of his club contract as a team expense) before his rights lapse 4 seasons after the draft or at age 27. Rights can be traded; AI teams stash at most one second-round pick a draft (one who isn't close to playing, or for whom there's no roster spot), a handful a year league-wide, and bring them over once they are ready.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "scoutingReports",
		key: "featureScoutingReports",
		core: true,
		name: "Scouting Reports",
		description:
			"Full scouting reports for every player, written by your scouting department (2-5 scouts made from your scouting budget, with specialties and biases): letter grades with ranges, comparisons, floor and ceiling, offense/defense breakdowns, flags, development plan, team fit and a bottom line, only from what your scouts can see. A Scouting page on every player, a printable scouting card, stock up/down history and a track record per scout. Off: the short report on the College/Overseas page stays as it was.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "scoutingListSummaries",
				name: "Scouting Summaries on Lists",
				description:
					"Also show short scouting summaries outside player pages: a line under each free agent, the players in a trade, hover cards in the Draft Board and Mock Draft, playoff opponent scouting and a draft preview in the Newspaper. Off: scouting reports are only on player pages.",
				type: "bool",
				default: false,
			},
		],
	},
	{
		id: "scoutingDepth",
		college: false,
		key: "featureScoutingDepth",
		core: true,
		name: "Scouting Director & Regions",
		description:
			'A Director of Scouting runs your scouting department: he assigns your scouts to five regions (East, West, Midwest/South, International, G League/Prep) by specialty, and prospects in covered regions are seen more often, so the fuzz on their ratings and sub-ratings narrows over the season (tournaments, a late-season showcase and the combine give big bumps; blind spots and late risers stay uncertain). Set one priority (or Auto). He keeps your Draft Board up to date every week (lock or drag players to keep them), files pro scouting reports on other teams\' players and free agents (a Pro Scouting tab), and scouts have careers: experience, specialties, reputation from their hit rates, favourite prospects ("our guy"), poaching, promotion and retirement. Needs Scouting Reports.',
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "scoutRoom",
		college: false,
		key: "featureScoutRoom",
		core: true,
		name: "Scout Consensus & Flags",
		description:
			'Every one of your scouts who has seen a prospect gives his own grade (through his own error and lean: specialty, region, experience, bias, "our guy"), so you see the consensus, how much the room disagrees (Agree, Mixed, Split: a wide split means less is known) and the outliers, plus up to four short red and green flags from his character and effort traits, his pre-draft record and his ratings (hidden traits only as unconfirmed hints, as far as your scouts can read them). On Draft Scouting, the Draft Board and the prospect\'s Scouting page. Needs Scouting Reports.',
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "coachingDepth",
		college: false,
		key: "featureCoachingDepth",
		core: true,
		name: "Coaching Staff Depth",
		description:
			"Three more staff jobs (shooting coach, strength & conditioning, video/analytics coordinator) with ratings, contracts and bounded effects that are neutral at average staff; development plans that the staff sets each offseason for every player from his weaknesses, archetype and role (a small shift within his yearly development toward the sub-ratings he works on, with a Development Report); and coaching careers: new coaches start as assistants and are promoted, good assistants are hired away as head coaches and carry their systems, with coaching trees. A Staff Report page each season, with delegation per area (Auto, Suggest, Manual). Needs Coaching Staff.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "coachMarket",
		college: false,
		key: "featureCoachMarket",
		name: "Coach Market & Succession",
		description:
			"Hiring a head coach or assistant becomes a market: interview up to 3 candidates per offseason (reveals his systems, personality, development leaning and fit with your roster, with some noise), candidates weigh team success, market size and salary, and AI teams make competing offers for the best ones (match the offer or lose him). Name one assistant your associate head coach (heir apparent): he grows toward head coach ratings and, when the head coach leaves, is promoted at once and keeps the players' system familiarity. When a head coach is fired during the season an assistant takes over as interim, and at season end you keep or replace him. AI teams name heirs and interims too. Needs Coaching Staff and Coaching Staff Depth.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "playerCoachRel",
		college: false,
		key: "featurePlayerCoachRel",
		name: "Player–Coach Relationships",
		description:
			"Each player builds a relationship with his head coach over the seasons they spend together: playing time against his role, how he developed, the coach's personality against his ego, winning and loyalty move it a little each season (Very close, Good, Neutral, Strained, Broken). It nudges his mood (a Coach relationship mood item, at most ±1.5, so re-signing with a coach he trusts is easier and a coach he clashed with harder, also as a free agent choosing a team whose coach he knows), and the size of his development plan. Shown on the player's contract & mood panel and on the coach page. Needs Coaching Staff.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "scoutSpecialties",
		college: false,
		key: "featureScoutSpecialties",
		name: "Scout Specialties & Assignments",
		description:
			"Each scout has a specialty: a region (US college or international), a position group (guards or bigs) or a skill (shooting or athleticism). Looks at a prospect in his specialty narrow the fuzz more and give sharper scouting report notes. Specialties show on the Scouting Department and in scout reports, and an Assignments tab lists which scouts cover which regions and prospects. Needs Scouting Director & Regions.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "frontOffice",
		college: false,
		key: "featureFrontOffice",
		core: true,
		name: "Front Office Budget",
		description:
			"Six front office departments on Team Finances (Scouting, Analytics, Medical, Travel & Sports Science, Coaching, Facilities) funded from an owner-set envelope that grows with market size: more in one means less elsewhere, and spending over the envelope costs owner mood. Analytics narrows your projection ranges in trades and free agency, sharpens the head coach's game management (with Coaching Systems) and makes AI GMs who spend on it lean analytics; Medical lowers injury rates and speeds older players' recovery on top of the health budget's shorter injuries; Travel & Sports Science softens travel, back-to-back and 3-in-4 fatigue (with Load, Fatigue & Venue or Injury Depth). Bounded, with diminishing returns, neutral at average spending. AI teams allocate by GM leanings and market size. A season review shows what your spending bought.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "ownerOffice",
		college: false,
		key: "featureOwnerOffice",
		name: "Owner's Office",
		description:
			"Each preseason the owner holds a budget meeting with you: a payroll ceiling (and whether he'll pay luxury tax), a profit target and a win target, from your market size, cash and last season. At season end the results against those goals nudge owner mood a little. You can also start arena and facilities projects (renovation, practice facility, new arena) on Team Finances, paid from cash over several seasons as an expense line; when done they raise your facilities level (and a new arena adds seats). The owner has a name and personality traits (patience sets the firing line, meddling how often he makes mid-season requests and ultimatums, loyalty to stars, luxury tax appetite), each request with an explicit mood stake; his mandates can be overridden for a mood cost. An Owner page shows all of it with a projected hot-seat call. AI teams get the same goals and owner traits and sometimes build when they are cash-rich. Needs budget.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "commercial",
		college: false,
		key: "featureCommercial",
		name: "Commercial Deals & Ownership",
		description:
			"Sponsorship and local TV become multi-year deals whose value depends on market size, recent success, star power (hype and population) and your arena/facilities; at expiry you pick one of three offers (long and safe, standard, or a one-season deal with a winning bonus) on Team Finances. A league-wide revenue sharing pool takes a share of each team's local revenue and pays it back out. Rarely a team is sold to a new owner (big spender, bottom line or win now) who weighs owner mood and spending differently; you get a season's notice if it's yours. Team Finances also gets a season P&L with cash reconciliation. Needs budget.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "featureRevenueSharePct",
				name: "Revenue Sharing",
				description:
					"Share of each team's local revenue (tickets, merchandise, sponsorship, local TV) paid into the pool at the end of the regular season. 0 turns it off.",
				type: "float",
				decoration: "percent",
				default: 10,
				min: 0,
				max: 50,
			},
			{
				key: "featureRevenueShareMode",
				name: "Revenue Sharing Payout",
				description:
					"Pay the pool out equally, or weighted toward small markets.",
				type: "string",
				default: "equal",
				values: [
					{ key: "equal", value: "Equally" },
					{ key: "smallMarkets", value: "To small markets" },
				],
			},
		],
	},
	{
		id: "frivolities",
		key: "featureFrivolities",
		name: "Extra Frivolities",
		description:
			"Redraft, Draft Pick Value, Jersey Numbers by Team, Family Trees, League Economics and Home Court pages (the ones available in this sport), and the Draft Lottery what-if simulator outside basketball.",
		default: true,
	},
	{
		id: "profileExportFull",
		key: "featureProfileExportFull",
		core: true,
		name: "Complete Profile Export",
		description:
			"Export profile (player pages) includes everything his pages and the league pages show about him: recruiting, playoffs and tournaments (college and pro), coaches by season, award finishes and votes, the tracking profile, contract details and mood history, every news entry, and his legacy (Hall of Fame plaque and speech, GOAT Lab rank, rivalry lines, face history). Off: the shorter export.",
		default: false,
		defaultNewLeague: true,
	},
	{
		id: "timeline",
		key: "featureTimeline",
		name: "League Timeline",
		description:
			"A season-by-season timeline of champions, MVPs, headlines, storylines, achievements, records and trades.",
		default: true,
		sports: BBGM,
	},
	{
		id: "hofBallot",
		key: "featureHofBallot",
		// Players never retire in a college league
		college: false,
		name: "Hall of Fame Ballot",
		description:
			'Retired players are voted into the Hall of Fame instead of being inducted the moment they retire: eligible a few seasons after retiring, a simulated vote of 400 voters (from the Hall of Fame score, with voter noise), 75% to get in, up to 10 years on the ballot (under 5% drops him), first-ballot tags, a "Class of" news item with the induction ceremony, and every year\'s results on Hall of Fame > Ballot. Off: players are inducted when they retire, as in the stock game.',
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "hofBallotWait",
				name: "Hall of Fame Waiting Period",
				description: "Seasons after retiring before a player is on the ballot.",
				type: "int",
				default: 3,
				min: 1,
				max: 10,
			},
			{
				key: "hofVeteransCommittee",
				name: "Veterans Committee",
				description:
					"Every few seasons a committee inducts one or two of the best players who fell off the ballot.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "featRarity",
		key: "featureFeatRarity",
		name: "Feat Rarity & Streaks",
		description:
			'Statistical feats get rarity labels when they happen ("first 60-point game since 2041", "3rd quintuple-double ever", "career-high 52 points") and a feat score normalized for the league\'s era and settings (game length, players on the court, league scoring) for ranking them. Team feats (150+ points, 25+ threes, 30-point comebacks) and streaks (consecutive triple-doubles, double-doubles and 30-point games, with running counters and the longest ever) are tracked as games are played, in the news and on Statistical Feats.',
		default: true,
		sports: BBGM,
	},
	{
		id: "recordsBook",
		key: "featureRecordsBook",
		name: "Records Book",
		description:
			"League and franchise records (career, season, single game, playoffs, team seasons and streaks) on a League History tab, kept as games are played.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "featureRecordsNews",
				name: "Record News",
				description:
					"A news item and notification when a league record (career, season, single game, wins, winning streak) is broken.",
				type: "bool",
				default: true,
			},
			{
				key: "featurePlayerRankings",
				name: "Player Page Rankings",
				description:
					"A Rankings section on player pages: where his career totals (regular season and playoffs) rank all-time and in each franchise he played for, and his top single seasons, with the gap to the next player up for active players.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "milestones",
		key: "featureMilestones",
		name: "Milestones",
		description:
			"Career milestones and all-time rank passes within reach, with the projected game, on a Player Stats tab and a dashboard card.",
		default: true,
		sports: BBGM,
		options: [
			{
				key: "featureMilestonesDashboard",
				name: "Milestones on Dashboard",
				description: "Show your players' upcoming milestones on the dashboard.",
				type: "bool",
				default: true,
			},
			{
				key: "featureMilestoneNotifications",
				name: "Milestone Notifications",
				description:
					"Pop up a notification when one of your players reaches a career milestone.",
				type: "bool",
				default: true,
			},
		],
	},
	{
		id: "rivalries",
		key: "featureRivalries",
		name: "Rivalries",
		description:
			"A rivalry score for every pair of teams (playoff meetings by round, close games, division, star duels, recent history), the Rivalries tab of Head-to-Head with Finals matchups and a rivalry timeline, and a rivals card on team history pages.",
		default: true,
		sports: BBGM,
	},
	{
		id: "rivalryStories",
		key: "featureRivalryStories",
		core: true,
		name: "Rivalry Stories",
		description:
			'With Rivalries: a game log kept for every pair of teams after each game, so each rivalry page gets its all-time record, streaks, eras, playoff history, best and closest games, player duels, players who crossed the rivalry, coaching matchups and a heat timeline; plus rivalry previews and recaps in the Newspaper, a "Rivalry renewed" storyline and rivalry context lines in Games to Watch.',
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
	},
	{
		id: "seriesRecaps",
		college: false,
		key: "featureSeriesRecaps",
		name: "Series Recaps",
		description:
			"A generated recap of every playoff series (game by game, leaders, series MVP, turning points, upsets and comebacks), the Series Recaps tab of Playoffs, recap links in the bracket and a news item when a series ends.",
		default: true,
		sports: BBGM,
	},
	{
		id: "hyphenatedNames",
		key: "featureHyphenatedNames",
		core: true,
		name: "Hyphenated Last Names",
		description:
			"Some new American players get a hyphenated last name made of two common surnames, like Smith-Jones. Only affects players generated while it is on.",
		default: false,
		defaultNewLeague: true,
		options: [
			{
				key: "hyphenatedNamesRate",
				name: "Hyphenated Last Name Rate",
				description:
					"Percentage of new American players with a hyphenated last name.",
				type: "float",
				decoration: "percent",
				default: 1,
				min: 0,
				max: 100,
			},
		],
	},
	{
		id: "unretire",
		college: false,
		key: "featureUnretire",
		name: "Unretirements",
		description:
			"Once a season at the start of free agency, a retired veteran may come back with a ratings boost and become a free agent.",
		default: false,
		sports: BBGM,
		options: [
			{
				key: "unretireChance",
				name: "Unretirement Chance",
				description: "Chance per season that one retired player comes back.",
				type: "float",
				decoration: "percent",
				default: 10,
				min: 0,
				max: 100,
			},
			{
				key: "unretireMinAge",
				name: "Unretirement Min Retirement Age",
				description:
					"Only players who retired at this age or older can come back.",
				type: "int",
				default: 35,
				min: 0,
			},
			{
				key: "unretireBoostMin",
				name: "Unretirement Min Ovr Boost",
				description: "Overall points added to his last rating, lower end.",
				type: "int",
				default: 3,
				min: 0,
				max: 100,
			},
			{
				key: "unretireBoostMax",
				name: "Unretirement Max Ovr Boost",
				description: "Overall points added to his last rating, upper end.",
				type: "int",
				default: 6,
				min: 0,
				max: 100,
			},
		],
	},
	{
		id: "careerEndings",
		college: false,
		key: "featureCareerEndings",
		name: "Career Endings",
		description:
			"How careers end, told in the news: retirements come with a reason (age, injuries, a title, no offers, a medical retirement, leaving to play overseas) and a career line, and big ones pop up. In the preseason a veteran in the last year of his contract may announce it will be his final season (a farewell season: a badge on his page, and he retires when it's over), and a veteran free agent may announce one last run, wanting a contender and taking less to join one. AI teams retire a great player's jersey in a ceremony one to three seasons after he retires (not if he comes back). Some former players become TV analysts, team ambassadors or scouts (coaching and front office jobs are separate).",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "careerEndingsMedicalCapHit",
				name: "Medical Retirement Cap Hit",
				description:
					"A player who takes a medical retirement with seasons left on his contract still counts against his team's payroll for one more season (like a released player's salary), instead of coming off right away.",
				type: "bool",
				default: false,
			},
		],
	},
	{
		id: "leagueEras",
		key: "featureLeagueEras",
		name: "League Eras",
		description:
			"The league's style of play drifts slowly from season to season: three-point tendency, pace, foul rate and offensive rebounding take a small random step each offseason, pulled back toward normal and nudged toward what the best teams did (if contenders shot more threes, threes trend up). Also continues a real-player league after its real seasons run out. Notable shifts are in the news, and League History → Eras lists each season's style.",
		default: false,
		defaultNewLeague: true,
		sports: BBGM,
		options: [
			{
				key: "featureLeagueErasVotes",
				name: "Rule-Change Votes",
				description:
					"Now and then (at most once a season) the league office proposes a rule change when something has gotten out of hand: heavy tanking (flatter lottery odds), a superteam paying the tax (a higher luxury tax rate) or a three-point share far from normal (moving the line). The teams vote, two thirds are needed, and the proposal and the result are in the news. Not in college leagues.",
				type: "bool",
				default: true,
			},
			{
				key: "featureLeagueErasUserVote",
				name: "Your Rule-Change Vote",
				description:
					"How your team votes on rule-change proposals: decided for you by what is good for your team, always yes or always no.",
				type: "string",
				values: [
					{ key: "auto", value: "Auto (your team's interest)" },
					{ key: "yes", value: "Always yes" },
					{ key: "no", value: "Always no" },
				],
				default: "auto",
			},
		],
	},
] as const satisfies readonly NativeFeatureDef[];

type Defs = (typeof NATIVE_FEATURES)[number];
type OptionDefs = Extract<Defs, { options: any }>["options"][number];
type NewDefs = Exclude<Defs, { existing: true }>;
type NewOptionDefs = Exclude<OptionDefs, { existing: true }>;

export type NativeFeatureId = Defs["id"];
export type NativeFeatureEnableKey = Defs["key"];
export type NativeFeatureOptionKey = OptionDefs["key"];
export type NativeFeatureSettingKey =
	| NativeFeatureEnableKey
	| NativeFeatureOptionKey;

type ValueOf<T> = T extends boolean
	? boolean
	: T extends number
		? number
		: string;

// Game attributes added by the registry (existing ones are declared in GameAttributesLeague already)
export type NativeFeatureGameAttributes = {
	[D in NewDefs as D["key"]]: boolean;
} & {
	[O in NewOptionDefs as O["key"]]: ValueOf<O["default"]>;
};

const allDefs: readonly NativeFeatureDef[] = NATIVE_FEATURES;

// perf: featureOn runs in hot loops (trade valuation, free agency), so look features and options up by key rather than scanning
// the registry. The first match wins, like find did.
const defsById = new Map<string, NativeFeatureDef>();
const optionsByKey = new Map<
	string,
	{ f: NativeFeatureDef; o: NonNullable<NativeFeatureDef["options"]>[number] }
>();
for (const f of allDefs) {
	if (!defsById.has(f.id)) {
		defsById.set(f.id, f);
	}
	for (const o of f.options ?? []) {
		if (!optionsByKey.has(o.key)) {
			optionsByKey.set(o.key, { f, o });
		}
	}
}

export const getNativeFeature = (id: NativeFeatureId) => defsById.get(id)!;

export const nativeFeatureAvailableInSport = (
	feature: NativeFeatureDef,
	sport: string,
) => !feature.sports || (feature.sports as readonly string[]).includes(sport);

// The settings every league is forced to (core features and core options): key -> value, for a sport and a league type
export const nativeCoreSettingsFor = (
	sport: string,
	college: boolean,
): Record<string, boolean | number | string> => {
	const out: Record<string, boolean | number | string> = {};
	for (const f of allDefs) {
		if (!nativeFeatureAvailableInSport(f, sport)) {
			continue;
		}
		if (f.core) {
			out[f.key] = !(college && f.college === false);
		}
		for (const o of f.options ?? []) {
			if (o.core) {
				out[o.key] = o.default;
			}
		}
	}
	return out;
};

// Every setting key of the registry (switches then options), including existing ones
export const NATIVE_FEATURE_SETTING_KEYS = allDefs.flatMap((f) => [
	f.key,
	...(f.options ?? []).map((o) => o.key),
]) as NativeFeatureSettingKey[];

// Keys of features (and their options) not available in this sport, so they can be hidden like other sport-specific
// settings
export const nativeFeatureKeysOtherSportsFor = (sport: string) =>
	allDefs
		.filter((f) => !nativeFeatureAvailableInSport(f, sport))
		.flatMap((f) => [f.key, ...(f.options ?? []).map((o) => o.key)]);

const buildDefaults = (newLeague: boolean, includeExisting: boolean) => {
	const out: Record<string, boolean | number | string> = {};
	for (const f of allDefs) {
		if (includeExisting || !f.existing) {
			out[f.key] =
				newLeague && f.defaultNewLeague !== undefined
					? f.defaultNewLeague
					: f.default;
		}
		for (const o of f.options ?? []) {
			if (includeExisting || !o.existing) {
				out[o.key] = o.default;
			}
		}
	}
	return out;
};

// For defaultGameAttributes: values used when a league has no such attribute (existing leagues get the features they
// already had)
export const nativeFeatureDefaults = buildDefaults(
	false,
	false,
) as NativeFeatureGameAttributes;

// For the UI local state before the worker syncs the league's values
export const nativeFeatureLocalDefaults = buildDefaults(false, true) as Record<
	NativeFeatureSettingKey,
	boolean | number | string
>;

// For the new league form
export const nativeFeatureNewLeagueDefaults = () =>
	buildDefaults(true, false) as NativeFeatureGameAttributes;

// For the league file JSON schema
export const nativeFeatureJsonSchemaProperties = () => {
	const out: Record<string, Record<string, unknown>> = {};
	for (const f of allDefs) {
		if (!f.existing) {
			out[f.key] = { type: "boolean" };
		}
		for (const o of f.options ?? []) {
			if (o.existing) {
				continue;
			}
			if (o.type === "bool") {
				out[o.key] = { type: "boolean" };
			} else if (o.type === "string") {
				out[o.key] = {
					type: "string",
					...(o.values ? { enum: o.values.map((v) => v.key) } : {}),
				};
			} else {
				out[o.key] = {
					type: o.type === "int" ? "integer" : "number",
					...(o.min !== undefined ? { minimum: o.min } : {}),
					...(o.max !== undefined ? { maximum: o.max } : {}),
				};
			}
		}
	}
	return out;
};

// Is a feature on? get reads a game attribute (g.get in the worker, the local state in the UI). Missing values count
// as the default, so a league from before the toggles existed keeps its features.
export const nativeFeatureEnabledForSport = (
	id: NativeFeatureId,
	get: (key: string) => unknown,
	sport: string,
) => {
	const f = getNativeFeature(id);
	if (!nativeFeatureAvailableInSport(f, sport)) {
		return false;
	}
	if (f.college === false && get("leagueType") === "college") {
		return false;
	}
	const value = get(f.key);
	return typeof value === "boolean" ? value : f.default;
};

// A feature option, falling back to its default. Bool options of a feature that is off read as false.
export const nativeFeatureOptionForSport = <
	T extends boolean | number | string,
>(
	key: NativeFeatureOptionKey,
	get: (key: string) => unknown,
	sport: string,
): T => {
	const found = optionsByKey.get(key);
	if (found) {
		const { f, o } = found;
		const value = get(key);
		const out =
			typeof value === typeof o.default ? (value as T) : (o.default as T);
		if (
			o.type === "bool" &&
			!nativeFeatureEnabledForSport(f.id as NativeFeatureId, get, sport)
		) {
			return false as T;
		}
		return out;
	}
	throw new Error(`Unknown native feature option ${key}`);
};
