interface UserEducation {
    school: string;
    degree?: string | null;
    fieldOfStudy?: string | null;
}

interface UserExperience {
    company: string;
    title: string;
}

interface RecipientExperience {
    title: string;
    company: string;
    duration: string;
    description: string;
}

interface RecipientEducation {
    school: string;
    degree: string;
    duration: string;
}

interface SharedConnections {
    sharedSchools: string[];
    sharedCompanies: string[];
    sharedLocation: boolean;
    sharedSkills: string[];
}

export function computeSharedConnections(opts: {
    userEducation: UserEducation[];
    userExperience: UserExperience[];
    userLocation?: string | null;
    userSkills: string[];
    recipientEducation?: RecipientEducation[];
    recipientExperience?: RecipientExperience[];
    recipientLocation?: string | null;
    recipientHeadline?: string | null;
    recipientAbout?: string | null;
}): SharedConnections {
    const {
        userEducation,
        userExperience,
        userLocation,
        userSkills,
        recipientEducation,
        recipientExperience,
        recipientLocation,
        recipientHeadline,
        recipientAbout,
    } = opts;

    // Find shared schools
    const userSchools = userEducation.map(e => e.school.toLowerCase().trim());
    const recipientSchools = (recipientEducation ?? []).map(e => e.school.toLowerCase().trim());
    const sharedSchools = userSchools.filter(s =>
        recipientSchools.some(rs => rs.includes(s) || s.includes(rs))
    );

    // Find shared companies
    const userCompanies = userExperience.map(e => e.company.toLowerCase().trim());
    const recipientCompanies = (recipientExperience ?? []).map(e => e.company.toLowerCase().trim());
    const sharedCompanies = userCompanies.filter(c =>
        recipientCompanies.some(rc => rc.includes(c) || c.includes(rc))
    );

    // Check location overlap
    const sharedLocation = !!(
        userLocation &&
        recipientLocation &&
        (userLocation.toLowerCase().includes(recipientLocation.toLowerCase().split(",")[0]) ||
            recipientLocation.toLowerCase().includes(userLocation.toLowerCase().split(",")[0]))
    );

    // Find shared skills by checking if user skills appear in recipient's headline or about
    const recipientText = [recipientHeadline, recipientAbout, ...(recipientExperience ?? []).map(e => e.title)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
    const sharedSkills = userSkills.filter(skill =>
        recipientText.includes(skill.toLowerCase())
    );

    return {
        sharedSchools: [...new Set(sharedSchools)].map(s => {
            // Return original casing from user data
            const original = userEducation.find(e => e.school.toLowerCase().trim() === s);
            return original?.school ?? s;
        }),
        sharedCompanies: [...new Set(sharedCompanies)].map(c => {
            const original = userExperience.find(e => e.company.toLowerCase().trim() === c);
            return original?.company ?? c;
        }),
        sharedLocation,
        sharedSkills: [...new Set(sharedSkills)],
    };
}

/**
 * Wilson score interval lower bound for ranking with small sample sizes.
 * Used to rank component strategies by success rate while accounting for sample size.
 */
export function wilsonScore(positive: number, total: number, confidence: number = 0.95): number {
    if (total === 0) return 0;

    // z value for 95% confidence
    const z = confidence === 0.95 ? 1.96 : 1.645;
    const phat = positive / total;

    const denominator = 1 + (z * z) / total;
    const center = phat + (z * z) / (2 * total);
    const spread = z * Math.sqrt((phat * (1 - phat) + (z * z) / (4 * total)) / total);

    return (center - spread) / denominator;
}
