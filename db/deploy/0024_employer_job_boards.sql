-- PDR-0040: employers whose own hiring systems showed jobs in Zambia when checked on 26 Dec 2026.
-- Data only, safe to run twice. An admin can pause any of them on Find jobs.
INSERT INTO public.job_sources (name, kind, listing_url) VALUES
	('KoBold Metals Zambia', 'employer', 'https://job-boards.greenhouse.io/zambold'),
	('One Acre Fund Zambia', 'ngo', 'https://job-boards.greenhouse.io/oneacrefundzambia'),
	('Apollo Agriculture', 'employer', 'https://jobs.lever.co/apolloagriculture'),
	('TopFloor', 'employer', 'https://apply.workable.com/topfloor-1/'),
	('Access Bank', 'employer', 'https://apply.workable.com/access-bank/'),
	('iDE', 'ngo', 'https://apply.workable.com/ide-global/'),
	('Radisson Hotel Group', 'employer', 'https://jobs.smartrecruiters.com/RHG'),
	('Customized Energy Solutions', 'employer', 'https://jobs.smartrecruiters.com/CustomizedEnergySolutions')
ON CONFLICT (listing_url) DO NOTHING;
