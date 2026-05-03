import { authClient } from "../lib/auth";
import SearchForm from "../components/SearchForm";
import RecentSearches from "../components/RecentSearches";

function getGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

export default function Home() {
    const { data: session } = authClient.useSession();
    const firstName = session?.user?.name?.split(" ")[0] ?? "";

    return (
        <div>
            <h1 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 32,
                fontWeight: 400,
                marginTop: 0,
                marginBottom: 4,
            }}>
                {getGreeting()}, {firstName}.
            </h1>
            <p style={{
                color: "var(--text-secondary)",
                fontSize: 15,
                marginTop: 0,
                marginBottom: 32,
            }}>
                Ready to reach out?
            </p>

            <SearchForm />

            <RecentSearches />
        </div>
    );
}
