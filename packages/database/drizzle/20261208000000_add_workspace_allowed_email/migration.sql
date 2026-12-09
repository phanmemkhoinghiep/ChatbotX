CREATE TABLE "WorkspaceAllowedEmail" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "email" text NOT NULL,
  "addedBy" bigint
);
--> statement-breakpoint
ALTER TABLE "WorkspaceAllowedEmail" ADD CONSTRAINT "WorkspaceAllowedEmail_workspaceId_Workspace_id_fk" FOREIGN KEY ("workspaceId") REFERENCES "public"."Workspace"("id") ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE "WorkspaceAllowedEmail" ADD CONSTRAINT "WorkspaceAllowedEmail_addedBy_User_id_fk" FOREIGN KEY ("addedBy") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
CREATE UNIQUE INDEX "WorkspaceAllowedEmail_workspaceId_email_key" ON "WorkspaceAllowedEmail" USING btree ("workspaceId","email");
