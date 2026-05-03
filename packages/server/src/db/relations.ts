import { relations } from "drizzle-orm";
import { extensionToken, outreachMessage, recipientProfile, user } from "./schema.js";

export const outreachMessageRelations = relations(outreachMessage, ({ one }) => ({
    recipientProfile: one(recipientProfile, {
        fields: [outreachMessage.recipientProfileId],
        references: [recipientProfile.id],
    }),
    user: one(user, {
        fields: [outreachMessage.userId],
        references: [user.id],
    }),
}));

export const recipientProfileRelations = relations(recipientProfile, ({ many }) => ({
    outreachMessages: many(outreachMessage),
}));

export const extensionTokenRelations = relations(extensionToken, ({ one }) => ({
    user: one(user, {
        fields: [extensionToken.userId],
        references: [user.id],
    }),
}));
