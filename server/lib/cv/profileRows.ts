// A member's work history and education, as the profile, the CV and employers see them.
import { and, desc, eq, isNull } from 'drizzle-orm';
import { certificateSeenAt } from '../certificateImage.js';
import { db } from '../../../db/connection.js';
import { educationProofs, talentEducation, talentExperience } from '../../../db/schema.js';

export async function profileRows(talentId: string) {
  const [experience, education] = await Promise.all([
    db
      .select({
        id: talentExperience.id,
        title: talentExperience.title,
        organisationName: talentExperience.organisationName,
        startYear: talentExperience.startYear,
        endYear: talentExperience.endYear,
        isCurrent: talentExperience.isCurrent,
        description: talentExperience.description,
        selfDeclared: talentExperience.selfDeclared,
      })
      .from(talentExperience)
      .where(and(eq(talentExperience.talentId, talentId), isNull(talentExperience.archivedAt)))
      .orderBy(desc(talentExperience.isCurrent), desc(talentExperience.startYear)),
    db
      .select({
        id: talentEducation.id,
        institution: talentEducation.institution,
        qualification: talentEducation.qualification,
        fieldOfStudy: talentEducation.fieldOfStudy,
        startYear: talentEducation.startYear,
        endYear: talentEducation.endYear,
        selfDeclared: talentEducation.selfDeclared,
        certificateSeenAt,
      })
      .from(talentEducation)
      .leftJoin(educationProofs, eq(educationProofs.educationId, talentEducation.id))
      .where(and(eq(talentEducation.talentId, talentId), isNull(talentEducation.archivedAt)))
      .orderBy(desc(talentEducation.endYear)),
  ]);
  return { experience, education };
}
