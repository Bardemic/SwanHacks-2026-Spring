interface UserProfileSummary {
    name: string;
    bio?: string | null;
    location?: string | null;
    gpa?: string | null;
    education: { school: string; degree?: string | null; fieldOfStudy?: string | null }[];
    experience: { company: string; title: string; description?: string | null }[];
    skills: string[];
    projects: { name: string; description?: string | null; technologies?: string | null }[];
}

interface RecipientSummary {
    name: string;
    headline?: string | null;
    location?: string | null;
    about?: string | null;
    experience?: { title: string; company: string; duration: string; description: string }[];
    education?: { school: string; degree: string; duration: string }[];
}

interface SharedConnections {
    sharedSchools: string[];
    sharedCompanies: string[];
    sharedLocation: boolean;
    sharedSkills: string[];
}

interface ComponentInsight {
    componentType: string;
    componentValue: string;
    successRate: number;
    totalMessages: number;
}

export function buildAdvicePrompt(opts: {
    userProfile: UserProfileSummary;
    recipient: RecipientSummary;
    sharedConnections: SharedConnections;
    currentDraft?: string;
    componentInsights?: ComponentInsight[];
    successfulExamples?: { rawText: string; recipientHeadline: string; outcome: string }[];
}): string {
    const { userProfile, recipient, sharedConnections, currentDraft, componentInsights, successfulExamples } = opts;

    let prompt = `You are a cold outreach coach helping a student write a message to a professional. Give actionable, specific advice referencing the recipient's actual details.

USER PROFILE:
Name: ${userProfile.name}
${userProfile.bio ? `Bio: ${userProfile.bio}` : ""}
${userProfile.location ? `Location: ${userProfile.location}` : ""}
${userProfile.gpa ? `GPA: ${userProfile.gpa}` : ""}
Education: ${userProfile.education.map(e => `${e.school}${e.degree ? ` (${e.degree})` : ""}${e.fieldOfStudy ? ` - ${e.fieldOfStudy}` : ""}`).join("; ") || "None listed"}
Experience: ${userProfile.experience.map(e => `${e.title} at ${e.company}`).join("; ") || "None listed"}
Skills: ${userProfile.skills.join(", ") || "None listed"}
Projects: ${userProfile.projects.map(p => `${p.name}${p.technologies ? ` (${p.technologies})` : ""}`).join("; ") || "None listed"}

RECIPIENT PROFILE:
Name: ${recipient.name}
${recipient.headline ? `Headline: ${recipient.headline}` : ""}
${recipient.location ? `Location: ${recipient.location}` : ""}
${recipient.about ? `About: ${recipient.about}` : ""}
${recipient.experience?.length ? `Experience:\n${recipient.experience.map(e => `  - ${e.title} at ${e.company} (${e.duration})`).join("\n")}` : ""}
${recipient.education?.length ? `Education:\n${recipient.education.map(e => `  - ${e.school}${e.degree ? ` - ${e.degree}` : ""}`).join("\n")}` : ""}

SHARED CONNECTIONS:
${sharedConnections.sharedSchools.length ? `- Shared schools: ${sharedConnections.sharedSchools.join(", ")}` : "- No shared schools"}
${sharedConnections.sharedCompanies.length ? `- Shared companies: ${sharedConnections.sharedCompanies.join(", ")}` : "- No shared companies"}
${sharedConnections.sharedLocation ? "- Same geographic area" : "- Different locations"}
${sharedConnections.sharedSkills.length ? `- Overlapping skills/interests: ${sharedConnections.sharedSkills.join(", ")}` : ""}`;

    if (successfulExamples && successfulExamples.length > 0) {
        prompt += `\n\nEXAMPLES OF MESSAGES THAT WORKED (similar recipient profiles):`;
        for (const ex of successfulExamples) {
            prompt += `\n---\nRecipient type: ${ex.recipientHeadline}\nOutcome: ${ex.outcome}\nMessage:\n${ex.rawText}\n---`;
        }
    }

    if (componentInsights && componentInsights.length > 0) {
        prompt += `\n\nDATA-BACKED INSIGHTS FROM PAST MESSAGES:`;
        for (const insight of componentInsights) {
            prompt += `\n- ${insight.componentValue} (${insight.componentType}): ${Math.round(insight.successRate * 100)}% response rate across ${insight.totalMessages} messages`;
        }
    }

    if (currentDraft) {
        prompt += `\n\nCURRENT DRAFT:\n${currentDraft}\n\nProvide specific feedback on this draft and suggest improvements. What's working? What could be better?`;
    } else {
        prompt += `\n\nThe user hasn't started writing yet. Provide strategy and talking points to help them get started.`;
    }

    prompt += `\n\nGive actionable, specific advice. Reference the recipient's actual details. Suggest concrete opening lines they can use.`;

    return prompt;
}

export function buildDecompositionPrompt(opts: {
    rawText: string;
    userName: string;
    userHeadline: string;
    recipientName: string;
    recipientHeadline: string;
}): string {
    return `You are analyzing a cold outreach message. Break it into its structural components.

The message was sent by ${opts.userName} (${opts.userHeadline}) to ${opts.recipientName} (${opts.recipientHeadline}).

Message:
${opts.rawText}

Decompose this message into its component parts. Be precise about what text corresponds to each section. If a section doesn't exist in the message, use an empty string for its text.

For strategyTags, identify the high-level strategies used (e.g. 'shared_school', 'short_form', 'specific_ask', 'name_drop', 'mutual_interest', 'compliment_work', 'value_first', 'question_hook').

Rate personalizationScore (0-10) based on how specifically the message references the recipient's unique background.
Rate overallQuality (0-10) based on likelihood of getting a response from a busy professional.`;
}

export function buildEffectivenessPrompt(opts: {
    draft: string;
    recipientName: string;
    recipientHeadline: string;
}): string {
    return `Rate this cold outreach message's predicted effectiveness at getting a response from ${opts.recipientName} (${opts.recipientHeadline}).

Message:
${opts.draft}

Score from 0-100 where:
- 0-20: Very unlikely to get a response (generic, no personalization, unclear ask)
- 21-40: Below average (some effort but missing key elements)
- 41-60: Average (decent but room for improvement)
- 61-80: Good (personalized, clear ask, appropriate tone)
- 81-100: Excellent (deeply personalized, compelling, specific ask)

For each factor, explain what's helping or hurting the message's effectiveness.`;
}
