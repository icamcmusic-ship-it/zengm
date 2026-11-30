import { lazyView } from "../util/lazyView.ts";

export const Account = lazyView(() => import("./Account/index.tsx"));
export const AccountUpdateCard = lazyView(
	() => import("./AccountUpdateCard.tsx"),
);
export const Achievements = lazyView(() => import("./Achievements.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as AdvancedPlayerSearch } from "./AdvancedPlayerSearch.tsx";
export const AllStar = lazyView(() => import("./AllStar.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as AllStarDunk } from "./AllStarDunk.tsx";
export const AllStarHistory = lazyView(() => import("./AllStarHistory.tsx"));
export const AllStarTeams = lazyView(() => import("./AllStarTeams/index.tsx"));
export const AllStarThree = lazyView(() => import("./AllStarThree.tsx"));
export const AllStarWeekend = lazyView(() => import("./AllStarWeekend.tsx"));
export const AllStarBallot = lazyView(() => import("./AllStarBallot.tsx"));
export const AutoExpand = lazyView(() => import("./AutoExpand.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as AutoRelocate } from "./AutoRelocate.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as AwardRaces } from "./AwardRaces.tsx";
export const AwardSettings = lazyView(
	() => import("./AwardSettings/index.tsx"),
);
export const AwardsRecords = lazyView(() => import("./AwardsRecords.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Colleges } from "./Colleges.tsx";
export const CollegeConfTournaments = lazyView(
	() => import("./CollegeConfTournaments.tsx"),
);
export const CollegeDepartures = lazyView(
	() => import("./CollegeDepartures.tsx"),
);
export const CollegePolls = lazyView(() => import("./CollegePolls.tsx"));
export const CollegeRecruiting = lazyView(
	() => import("./CollegeRecruiting.tsx"),
);
export const CollegeNit = lazyView(() => import("./CollegeNit.tsx"));
export const CollegeCarousel = lazyView(() => import("./CollegeCarousel.tsx"));
export const CollegePortal = lazyView(() => import("./CollegePortal.tsx"));
export const ComparePlayers = lazyView(
	() => import("./ComparePlayers/index.tsx"),
);
export const Countries = lazyView(() => import("./Countries.tsx"));
export const CustomizePlayer = lazyView(
	() => import("./CustomizePlayer/index.tsx"),
);
export const DailySchedule = lazyView(() => import("./DailySchedule.tsx"));
export const DangerZone = lazyView(() => import("./DangerZone/index.tsx"));
export const Dashboard = lazyView(() => import("./Dashboard.tsx"));
export const DefaultNewLeagueSettings = lazyView(
	() => import("./DefaultNewLeagueSettings/index.tsx"),
);
export const DeleteOldData = lazyView(() => import("./DeleteOldData.tsx"));
export const Depth = lazyView(() => import("./Depth.tsx"));
export const Draft = lazyView(() => import("./Draft/index.tsx"));
export const DraftHistory = lazyView(() => import("./DraftHistory.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as DraftLottery } from "./DraftLottery.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as DraftPicks } from "./DraftPicks.tsx";
export const DraftScouting = lazyView(
	() => import("./DraftScouting/index.tsx"),
);
export const DraftBoard = lazyView(() => import("./DraftBoard.tsx"));
export const MockDraft = lazyView(() => import("./MockDraft.tsx"));
export const DraftCombine = lazyView(() => import("./DraftCombine.tsx"));
export const BigBoards = lazyView(() => import("./BigBoards.tsx"));
export const CollegeOverseas = lazyView(
	() => import("./CollegeOverseas/index.tsx"),
);
export const DraftTeamHistory = lazyView(
	() => import("./DraftTeamHistory.tsx"),
);
export const Dropbox = lazyView(() => import("./Dropbox.tsx"));
export const EditAwardWinners = lazyView(
	() => import("./EditAwardWinners.tsx"),
);
export const EightyTwoZeroDraft = lazyView(
	() => import("./EightyTwoZeroDraft.tsx"),
);
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Exhibition } from "./Exhibition.tsx";
export const ExhibitionGame = lazyView(() => import("./ExhibitionGame.tsx"));
export const ExpansionDraft = lazyView(() => import("./ExpansionDraft.tsx"));
export const ExportLeague = lazyView(() => import("./ExportLeague.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as ExportPlayers } from "./ExportPlayers.tsx";
export const ExportStats = lazyView(() => import("./ExportStats.tsx"));
export const FantasyDraft = lazyView(() => import("./FantasyDraft.tsx"));
export const FreeAgents = lazyView(() => import("./FreeAgents.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Frivolities } from "./Frivolities.tsx";
export const FrivolitiesDraftClasses = lazyView(
	() => import("./FrivolitiesDraftClasses.tsx"),
);
export const FrivolitiesDraftPosition = lazyView(
	() => import("./FrivolitiesDraftPosition.tsx"),
);
export const FrivolitiesJerseyNumbers = lazyView(
	() => import("./FrivolitiesJerseyNumbers.tsx"),
);
export const FrivolitiesTeamSeasons = lazyView(
	() => import("./FrivolitiesTeamSeasons.tsx"),
);
export const FrivolitiesTrades = lazyView(
	() => import("./FrivolitiesTrades.tsx"),
);
export const GlobalSettings = lazyView(
	() => import("./GlobalSettings/index.tsx"),
);
export const GmHistory = lazyView(() => import("./GmHistory.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as GameLog } from "./GameLog.tsx";
export const GodMode = lazyView(() => import("./GodMode.tsx"));
export const HallOfFame = lazyView(() => import("./HallOfFame.tsx"));
export const HallOfFameBallot = lazyView(
	() => import("./HallOfFameBallot.tsx"),
);
export const HallOfFameWatch = lazyView(() => import("./HallOfFameWatch.tsx"));
export const HeadToHead = lazyView(() => import("./HeadToHead.tsx"));
export const HeadToHeadAll = lazyView(() => import("./HeadToHeadAll.tsx"));
export const History = lazyView(() => import("./History.tsx"));
export const HistoryAll = lazyView(() => import("./HistoryAll.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as ImportPlayers } from "./ImportPlayers.tsx";
export const ImportPlayersReal = lazyView(
	() => import("./ImportPlayersReal.tsx"),
);
export const Inbox = lazyView(() => import("./Inbox.tsx"));
export const Injuries = lazyView(() => import("./Injuries.tsx"));
export const KeyboardShortcuts = lazyView(
	() => import("./KeyboardShortcuts.tsx"),
);
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Leaders } from "./Leaders.tsx";
export const LeadersProgressive = lazyView(
	() => import("./LeadersProgressive.tsx"),
);
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as LeadersYears } from "./LeadersYears.tsx";
export const LeagueDashboard = lazyView(
	() => import("./LeagueDashboard/index.tsx"),
);
export const LeagueFinances = lazyView(() => import("./LeagueFinances.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as LeagueStats } from "./LeagueStats.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as LiveGame } from "./LiveGame/index.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as LoginOrRegister } from "./LoginOrRegister/index.tsx";
export const LostPassword = lazyView(() => import("./LostPassword.tsx"));
export const ManageConfs = lazyView(() => import("./ManageConfs.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as ManageTeams } from "./ManageTeams/index.tsx";
export const Message = lazyView(() => import("./Message/index.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Most } from "./Most/index.tsx";
export const MultiTeamMode = lazyView(() => import("./MultiTeamMode.tsx"));
export const NegotiationList = lazyView(() => import("./NegotiationList.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as NewLeague } from "./NewLeague/index.tsx";
export const NewTeam = lazyView(() => import("./NewTeam.tsx"));
export const News = lazyView(() => import("./News.tsx"));
export const Newspaper = lazyView(() => import("./Newspaper/index.tsx"));
export const Notes = lazyView(() => import("./Notes.tsx"));
export const Player = lazyView(() => import("./Player/index.tsx"));
export const PlayerBios = lazyView(() => import("./PlayerBios.tsx"));
export const PlayerFeats = lazyView(() => import("./PlayerFeats.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as PlayerGameLog } from "./PlayerGameLog.tsx";
export const PlayerPreDraft = lazyView(
	() => import("./PlayerPreDraft/index.tsx"),
);
export const PlayerTraits = lazyView(() => import("./PlayerTraits.tsx"));
export const PlayerScouting = lazyView(() => import("./PlayerScouting.tsx"));
export const ScoutingDepartment = lazyView(
	() => import("./ScoutingDepartment.tsx"),
);
export const StaffReport = lazyView(() => import("./StaffReport.tsx"));
export const OffEmphasis = lazyView(() => import("./OffEmphasis.tsx"));
export const ProScouting = lazyView(() => import("./ProScouting.tsx"));
export const PlayerRatingDists = lazyView(
	() => import("./PlayerRatingDists.tsx"),
);
export const PlayerRatings = lazyView(() => import("./PlayerRatings.tsx"));
export const PlayerStatDists = lazyView(() => import("./PlayerStatDists.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as PlayerGraphs } from "./PlayerGraphs/index.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as PlayerStats } from "./PlayerStats.tsx";
export const Playoffs = lazyView(() => import("./Playoffs.tsx"));
export const PowerRankings = lazyView(() => import("./PowerRankings.tsx"));
export const ProtectPlayers = lazyView(() => import("./ProtectPlayers.tsx"));
export const Relatives = lazyView(() => import("./Relatives.tsx"));
export const ResetPassword = lazyView(() => import("./ResetPassword.tsx"));
export const Roster = lazyView(() => import("./Roster/index.tsx"));
export const RosterContinuity = lazyView(
	() => import("./RosterContinuity.tsx"),
);
export const SavedTrades = lazyView(() => import("./SavedTrades.tsx"));
export const Schedule = lazyView(() => import("./Schedule.tsx"));
export const ScheduleEditor = lazyView(
	() => import("./ScheduleEditor/index.tsx"),
);
export const ScheduledEvents = lazyView(
	() => import("./ScheduledEvents/index.tsx"),
);
export const SeasonPreview = lazyView(() => import("./SeasonPreview.tsx"));
export const Settings = lazyView(() => import("./Settings/index.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Standings } from "./Standings.tsx";
export const TeamFinances = lazyView(() => import("./TeamFinances/index.tsx"));
export const TeamGraphs = lazyView(() => import("./TeamGraphs/index.tsx"));
export const TeamHistory = lazyView(() => import("./TeamHistory/index.tsx"));
export const TeamRecords = lazyView(() => import("./TeamRecords.tsx"));
export const TeamStatDists = lazyView(() => import("./TeamStatDists.tsx"));
export const TeamStats = lazyView(() => import("./TeamStats.tsx"));
export const Lineups = lazyView(() => import("./Lineups.tsx"));
export const TragicDeaths = lazyView(() => import("./TragicDeaths.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Trade } from "./Trade/index.tsx";
export const TradeOffers = lazyView(() => import("./TradeOffers.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Rumors } from "./Rumors.tsx";
export const TradeProposals = lazyView(() => import("./TradeProposals.tsx"));
export const TradeMarket = lazyView(() => import("./TradeMarket.tsx"));
export const TradeValueChart = lazyView(() => import("./TradeValueChart.tsx"));
export const TradeThree = lazyView(() => import("./TradeThree/index.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as TradeSummary } from "./TradeSummary/index.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as TradingBlock } from "./TradingBlock/index.tsx";
export const Transactions = lazyView(() => import("./Transactions.tsx"));
export const UpcomingFreeAgents = lazyView(
	() => import("./UpcomingFreeAgents.tsx"),
);
export const Upgrade65 = lazyView(() => import("./Upgrade65.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as WatchList } from "./WatchList.tsx";
export const Wrapped = lazyView(() => import("./Wrapped/index.tsx"));
export const WrappedCompare = lazyView(() => import("./WrappedCompare.tsx"));
export const Storylines = lazyView(() => import("./Storylines/index.tsx"));
export const Archetypes = lazyView(() => import("./Archetypes.tsx"));
export const Hype = lazyView(() => import("./Hype.tsx"));
export const BestGames = lazyView(() => import("./BestGames.tsx"));
export const AwardVote = lazyView(() => import("./AwardVote.tsx"));
export const AwardHistory = lazyView(() => import("./AwardHistory.tsx"));
export const Timeline = lazyView(() => import("./Timeline.tsx"));
export const LeagueExtras = lazyView(() => import("./LeagueExtras.tsx"));
export const FaceStyleGallery = lazyView(
	() => import("./FaceStyleGallery.tsx"),
);
export const ForkManual = lazyView(() => import("./ForkManual/index.tsx"));
export const LeagueAchievements = lazyView(
	() => import("./LeagueAchievements/index.tsx"),
);
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as TradeGrader } from "./TradeGrader.tsx";
export const ContractValue = lazyView(() => import("./ContractValue.tsx"));
export const CapSheet = lazyView(() => import("./CapSheet.tsx"));
export const FreeAgentOffers = lazyView(() => import("./FreeAgentOffers.tsx"));
export const Redraft = lazyView(() => import("./LeagueHistory/Redraft.tsx"));
export const PickValue = lazyView(
	() => import("./LeagueHistory/PickValue.tsx"),
);
export const JerseyNumbersTeams = lazyView(
	() => import("./LeagueHistory/JerseyNumbersTeams.tsx"),
);
export const FamilyTrees = lazyView(
	() => import("./LeagueHistory/FamilyTrees.tsx"),
);
export const LeagueEconomics = lazyView(
	() => import("./LeagueHistory/LeagueEconomics.tsx"),
);
export const HomeCourt = lazyView(
	() => import("./LeagueHistory/HomeCourt.tsx"),
);
export const Staff = lazyView(() => import("./Staff/index.tsx"));
export const Coach = lazyView(() => import("./Coach.tsx"));
export const Gm = lazyView(() => import("./Gm.tsx"));
export const BracketArchive = lazyView(() => import("./BracketArchive.tsx"));
export const BracketChallenge = lazyView(
	() => import("./BracketChallenge.tsx"),
);
export const Coaches = lazyView(() => import("./Coaches.tsx"));
export const FrontOffices = lazyView(() => import("./FrontOffices.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as CoachNotes } from "./CoachNotes.tsx";
export const DevelopmentReport = lazyView(
	() => import("./DevelopmentReport.tsx"),
);
export const Owner = lazyView(() => import("./Owner.tsx"));
export const SkillBadges = lazyView(() => import("./SkillBadges.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as RecordsBook } from "./RecordsBook.tsx";
export const LeagueEras = lazyView(() => import("./LeagueEras.tsx"));
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Milestones } from "./Milestones.tsx";
// (statically imported elsewhere too, so it stays in the main bundle)
export { default as Rivalries } from "./Rivalries.tsx";
export const SeriesRecaps = lazyView(() => import("./SeriesRecaps.tsx"));
