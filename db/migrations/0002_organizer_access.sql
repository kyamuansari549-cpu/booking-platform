CREATE TABLE "organizer_access" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"status" varchar(12) DEFAULT 'PENDING' NOT NULL,
	"reason" text NOT NULL,
	"reviewed_by" uuid,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizer_access" ADD CONSTRAINT "organizer_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_access" ADD CONSTRAINT "organizer_access_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;