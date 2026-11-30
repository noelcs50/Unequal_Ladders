/*********************************************************
This code uses the One Summer Plus 2012 analysis data
set to generate the tables and figures for "Summer Jobs
Reduce Youth Violence among Disadvantaged Youth."
 
Because some of the variables have been masked to 
preserve confidentiality, not all results in the paper 
will be replicable. See the "Read Me" file or section
1.5 of the Science Online Supplementary Materials 
before using this code.

Written by Sara Heller
hellersa@sas.upenn.edu
**********************************************************/


clear 
log close _all
file close _all
set more off
eststo clear


# delimit;


/*	Set directories	*/
global dir "/yourpathname_here";
global plus_analysisdata ${dir}/Replication_data_OneSummerPlus2012.dta;
global regout ${dir}/Results;


use "$plus_analysisdata";
log using ${dir}/OneSummerPlus2012_tables_figures.txt, text replace;


/***	Define baseline covariates for regressions		***/

/*	Left out categories: highest # of victimizations/arrests for 
	each crime type,lowest age group. 
	Missing data is imputed as 0 with a dummy for missingness included. */

local base_covs DI_frlunch DI_age_15to16 DI_age_16to17 DI_age_17to18 
		DI_age_18up DI_hisp DI_reg_grade0 DI_reg_grade9 DI_reg_grade10 
		DI_reg_grade11 DI_reg_grade12 DI_nogrades_fa1112 DI_reg_numAs_fa1112 
		DI_reg_numBs_fa1112 DI_reg_numCs_fa1112 DI_reg_numDs_fa1112 
		DI_reg_numFs_fa1112 DI_att_sumsch11 DI_missing_1112 
		DI_reg_totaloutsusp_disc1112 DI_reg_totalinsusp_disc1112 
		DI_reg_tot_min_inc_1112 DI_reg_tot_sev_inc_1112 
		DI_reg_perc_daysabs_1112 DI_unemp DI_med_inc DI_bel_pov DI_atleast_hs 
		DI_reg_vio_cr basevict_viol_0 basevict_viol_1 basevict_nonviol_0 
		basearr_viol_0 basearr_viol_1 basearr_prop_0 basearr_prop_1  
		basearr_drugs_0 basearr_drugs_1 basearr_oth_0 basearr_oth_1 ;


	
		
* ---------------------------------- *
* --- Descriptive Stats, Table 1 --- *
* ---------------------------------- *;

/*	Note that descriptive statistics will not match
	the results reported in the paper for de-identified 
	variables. */
	
/*	Uses non-missing baseline data */	

file open Table1 using ${regout}/Table1.txt, write replace;

file write Table1  _tab "Control Mean" _tab "Treatment Mean"
	_tab "P-Value" _n _tab "(N = 904)" _tab "(N = 730)" _n
	"Demographics" _n;

foreach var of varlist DI_age_continuous DI_grade_pre DI_black 
	DI_hisp DI_frlunch {;

	qui areg `var' treat, a(block_number) robust;
	local t = _b[treat]/_se[treat];
	local p = 2*ttail(e(df_r),abs(`t'));
	qui sum `var' if treat==0;
	local cm = r(mean);
	qui sum `var' if treat==1;
	local tm = r(mean);
	
	file write Table1 "`var'" _tab %7.2f (`cm') _tab %7.2f (`tm') _tab
		%1.2f (`p') _n;
};	

file write Table1 _n "Schooling" _n;


foreach var of varlist DI_perc_daysabs_1112 DI_GPA_fa1112 
	DI_att_sumsch11  {;

	qui areg `var' treat, a(block_number) robust;
	local t = _b[treat]/_se[treat];
	local p = 2*ttail(e(df_r),abs(`t'));
	qui sum `var' if treat==0;
	local cm = r(mean);
	qui sum `var' if treat==1;
	local tm = r(mean);
	
	file write Table1 "`var'" _tab %7.2f (`cm') _tab %7.2f (`tm') _tab
		%1.2f (`p') _n;
};		
	
file write Table1 _n "Crime & Victimization" _n;


foreach var of varlist everarrest_pre numarrest_pre_viol 
	numarrest_pre_prop numarrest_pre_drugs numarrest_pre_oth
	evervict_pre numvict_pre {;

	qui areg `var' treat, a(block_number) robust;
	local t = _b[treat]/_se[treat];
	local p = 2*ttail(e(df_r),abs(`t'));
	qui sum `var' if treat==0;
	local cm = r(mean);
	qui sum `var' if treat==1;
	local tm = r(mean);
	
	file write Table1 "`var'" _tab %7.2f (`cm') _tab %7.2f (`tm') _tab
		%1.2f (`p') _n;
};		
		

file write Table1 _n "Neighborhood Characteristics" _n;


foreach var of varlist DI_unemp DI_bel_pov DI_med_inc DI_vio_cr{;

	qui areg `var' treat, a(block_number) robust;
	local t = _b[treat]/_se[treat];
	local p = 2*ttail(e(df_r),abs(`t'));
	qui sum `var' if treat==0;
	local cm = r(mean);
	qui sum `var' if treat==1;
	local tm = r(mean);
	
	file write Table1 "`var'" _tab %7.2f (`cm') _tab %7.2f (`tm') _tab
		%1.2f (`p') _n;
};			
	
	
file close Table1;






* -------------------------------------------------- *
* --- Violent-Crime Arrest ITT by Group, Table 2 --- *
* -------------------------------------------------- *;



/*	Calculate effect by group and SEs on treatment arm differences */

foreach c in viol {;
	
	qui areg numarrest_post_`c' treatA treatB `base_covs', 
		a(block_number) robust;
	eststo `c'_bygr;

	mat b`c' = e(b);
	scalar coefdiff`c' = b`c'[1,1] - b`c'[1,2];

	mat cov`c' = e(V);
	scalar sediff`c' = sqrt(cov`c'[1,1]+cov`c'[2,2]-(2*cov`c'[2,1]));

	eststo `c'_bygr, add(diff coefdiff`c');
	eststo `c'_bygr, add(sediff sediff`c');
	
	estout `c'_bygr using ${regout}/Table2.txt, replace 
		keep(treatA treatB) cells(b(star fmt(4)) 
		se(par fmt(4))) varlabels(treatA JobsOnly treatB Jobs+SEL)
		starlevels(* 0.10 ** 0.05 *** 0.01) stat(diff sediff);
};




* --------------------------- *
* --- Crime ITT, Figure 1 --- *
* --------------------------- *;


preserve;

/*	Calculate ITTs, confidence intervals, and control means */

foreach var of varlist numarrest_post_viol numarrest_post_prop 
	numarrest_post_drugs numarrest_post_oth {;
	
	qui areg `var' treat `base_covs', a(block_number) robust;
	gen cf`var' = _b[treat];
	gen ci_low`var' = _b[treat] - 1.96*_se[treat];
	gen ci_hi`var' = _b[treat] + 1.96*_se[treat];
	qui sum `var' if treat==0;
	gen cm`var' = r(mean);
};


keep cf* ci_low* ci_hi* cm*;
keep if _n<=12;

gen order=1 if _n==1;
replace order=2 if _n==2;
replace order = 4 if _n==3;
replace order = 5 if _n==4;
replace order= 7 if _n==5;
replace order = 8 if _n==6;
replace order = 10 if _n==7;
replace order = 11 if _n==8;
replace order = 1.5 if _n==9;
replace order = 4.5 if _n==10;
replace order = 7.5 if _n==11;
replace order = 10.5 if _n==12;

/* 	Put control means, regression-adjusted treatment means, 
	ITTs, and confidence intervals in order for graphing */

gen cm = cmnumarrest_post_viol if order==1;
gen tm = cmnumarrest_post_viol + cfnumarrest_post_viol if order==2;
gen itt = cfnumarrest_post_viol if order==1.5;
gen ci_low = ci_lownumarrest_post_viol if order==1.5;
gen ci_hi = ci_hinumarrest_post_viol if order==1.5;

replace cm = cmnumarrest_post_prop if order==4;
replace tm = cmnumarrest_post_prop + cfnumarrest_post_prop if order==5;
replace itt = cfnumarrest_post_prop if order==4.5;
replace ci_low = ci_lownumarrest_post_prop if order==4.5;
replace ci_hi = ci_hinumarrest_post_prop if order==4.5;

replace cm = cmnumarrest_post_drugs if order==7;
replace tm = cmnumarrest_post_drugs + cfnumarrest_post_drugs if order==8;
replace itt = cfnumarrest_post_drugs if order==7.5;
replace ci_low = ci_lownumarrest_post_drugs if order==7.5;
replace ci_hi = ci_hinumarrest_post_drugs if order==7.5;

replace cm = cmnumarrest_post_oth if order==10;
replace tm = cmnumarrest_post_oth + cfnumarrest_post_oth if order==11;
replace itt = cfnumarrest_post_oth if order==10.5;
replace ci_low = ci_lownumarrest_post_oth if order==10.5;
replace ci_hi = ci_hinumarrest_post_oth if order==10.5;



/*	Figure 1  */

graph twoway bar cm order if (order==1|order==4|order==7|order==10) , fcolor(white) 
	lcolor(black) lwidth(thin) ylabel(, nogrid)  || bar tm order if order==2|order==5|order==8|order==11, 
	fcolor(gs10) lcolor(black) lwidth(thin) xlabel(1.5 "Violent" 
	4.6 "Property" 7.5 "Drug" 10.5 "Other", notick) xtitle("") 
	xscale(r(0 .121)) ylabel(0(.02).13, nogrid)
	ytitle("Average # arrests per youth", size(medium)) plotregion(margin(zero))
	text(.085 1 "0.091") text(.045 2 "0.051") text(.033 4 "0.039") text(.045 5 "0.051")
	text(.043 7 "0.049") text(.048 8 "0.054") text(.117 10 "0.123") text(.116 11 "0.122")	
	legend(order (1 "Control mean" 2 "Treatment mean") pos(12))
	graphregion(color(white)); 

	
graph save ${regout}/Fig1a.gph, replace;	
	
	
graph twoway bar itt order if (order==1.5 | order==4.5 | 
	order==7.5|order==10.5), yscale(r(-.08 .05)) ylabel(-.08(.02).04, nogrid) color(gs5) 
	yline(0, lcolor(black)) || 
	rcap ci_hi ci_low order, color(black) 
	legend(order (1 "Difference (ITT)" - 2 "95% confidence interval")) 
	ytitle("Intent-to-treat program effect", size(medium)) 
	xlabel(,nolabels notick)
	xtitle("") xscale(r(0 .121)) text(.025 1.5 "{bf:-0.0395**}", size(medium)) 
	text(.012 1.5 "{bf:(-43%)}", size(medium)) text(-.022 4.5 "0.0124", size(medium)) 
	text(-.04 7.5 "0.0054", size(medium)) text(-.058 10.5 "-0.0004", size(medium)) 
	graphregion(color(white)) yscale(r(-.08 .05)) ylabel(-.08(.04).04, nogrid);
		
	
graph save ${regout}/Fig2a.gph, replace;


graph combine ${regout}/Fig1a.gph ${regout}/Fig2a.gph, 
	col(1) imargin(0 0 0 0) graphregion(margin(l=20 r=20) 
	fcolor(white)) plotregion(color(white));
	

graph save ${regout}/Figure1.gph, asis replace;


restore;






* ---------------------------------------- *
* --- Violence ITT over time, Figure 2 --- *
* ---------------------------------------- *;

preserve;


/*	Calculate ITTs and confidence intervals by month for cumulative effect  */

forvalues n = 1/16 {;
	qui areg numarrest_viol_m`n' treat `base_covs', a(block_number) robust;
	gen coef`n' = _b[treat];
	gen ci_low`n' = _b[treat] - 1.96*_se[treat];
	gen ci_hi`n' = _b[treat] + 1.96*_se[treat];
	qui sum numarrest_viol_m`n' if treat==0;
	gen cm`n' = r(mean);
};



/* Keep only one row and reshape into month panel */

keep coef* ci_low* ci_hi* cm*;
keep if _n==1;
gen n=1;
reshape long coef ci_low ci_hi cm, i(n) j(month);
drop n;


graph twoway rarea ci_hi ci_low month if month>=1 & ci_hi<.025, 
color(gs14) sort ysc(r(-.08 .02)) ylabel(-.08(.04)0) xlabel(1(1)16) 
ytitle("{stSans:Cumulative decrease in}" "{stSans:violent-crime arrests}", size(medium)) 
yline(0, lcolor(black) lwidth(thin)) xline(3, lcolor(black) lpattern(dash) lwidth(thin)) ||
line coef month if month>=1 & coef<.025, lcolor(black) ysc(r(-.08 .02)) ylabel(-.08(.04)0)
xtitle("{stSans:Months since random assignment}", size(medium)) text(-.08 3.15 "End of program", 
size(small)) legend(order(2 "Intent-to-treat program effect" 1 
"95% confidence interval") width(120) size(medsmall) symxsize(*.8)) graphregion(fcolor(white));
 
 
graph save ${regout}/Figure2, replace asis;


restore;






* --------------------------------------- *
* --- Program Participation, Table S1 --- *
* --------------------------------------- *;


file open TableS1 using ${regout}/TableS1.txt, write replace;

file write TableS1  _tab "Offered Treatment" _tab _tab _tab 
	"Conditional on Attending" _n _tab "Treatment" _tab "Jobs Only" _tab 
	"Jobs + SEL" _tab "Treatment" _tab "Jobs Only" _tab "Jobs + SEL" _n;

foreach var of varlist participated ever_work ever_sel total_daysattended
	lastday {;
	
	qui sum `var' if treat==1;
	local tm`var' = r(mean);
	qui sum `var' if treatA==1;
	local tAm`var' = r(mean);
	qui sum `var' if treatB==1;
	local tBm`var' = r(mean);
	
	qui sum `var' if treat==1 & participated==1;
	local ptm`var' = r(mean);
	qui sum `var' if treatA==1 & participated==1;
	local ptAm`var' = r(mean);
	qui sum `var' if treatB==1 & participated==1;
	local ptBm`var' = r(mean);

file write TableS1 "`var'" _tab %4.2f (`tm`var'') _tab %4.2f (`tAm`var'') 
	_tab %4.2f (`tBm`var'') _tab %4.2f (`ptm`var'') _tab %4.2f (`ptAm`var'') 
	_tab %4.2f (`ptBm`var'') _n;	
};	


foreach var of varlist treat treatA treatB {;	
	qui sum `var' if `var'==1;
	local n`var' = r(N);
	qui sum `var' if `var'==1 & participated==1;
	local pn`var' = r(N);
};

file write TableS1 "N" _tab %3.0f (`ntreat') _tab %3.0f (`ntreatA')
	_tab %3.0f (`ntreatB') _tab %3.0f (`pntreat') _tab %3.0f (`pntreatA')
	_tab %3.0f (`pntreatB');
	
file close TableS1;	







* --------------------------- *
* --- Crime TOT, Table S2 --- *
* --------------------------- *;

eststo clear;
scalar drop _all;


foreach c in viol prop drugs oth  {;
	qui ivregress 2sls numarrest_post_`c' _Iblock* `base_covs' 
		(participated = treat), robust;
	eststo TOT`c';
	local b`c'=_b[participated];
	
	/*	Calculate control complier mean  */
	qui sum numarrest_post_`c' if treat==1 & participated==1;
	local tp=r(mean);
	scalar ccm`c'=`tp' - `b`c'';
	estadd scalar CCM = ccm`c' : TOT`c';
};

local crimeTOT TOTviol TOTprop TOTdrugs TOToth;
estout `crimeTOT' using ${regout}/TableS2.txt, replace keep(participated) 
		cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
		starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);








* ----------------------------------- *
* --- Crime Poisson ITT, Table S3 --- *
* ----------------------------------- *;

eststo clear;
scalar drop _all;



/*	Use limited covariates to ensure convergence.
	Drug crimes still will not converge with standard
	algorithm; use "difficult" option, which 
	changes stepping algorithm in non-concave regions */

local base_covs_lmtd DI_age_continuous numvict_pre_nonviol 
numvict_pre_viol numarrest_pre_viol numarrest_pre_prop 
numarrest_pre_drugs numarrest_pre_oth;

foreach c in viol prop drugs oth {;
	qui poisson numarrest_post_`c' treat `base_covs_lmtd' _I*, robust diff;
	eststo Pois`c';
	
	qui margins, dydx(treat) post;
	scalar m`c' = _b[treat];
	estadd scalar AME = m`c' : Pois`c';
};


local crimePois Poisviol Poisprop Poisdrugs Poisoth;
estout `crimePois' using ${regout}/TableS3.txt, replace keep(treat) 
		cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
		starlevels(* 0.10 ** 0.05 *** 0.01) stat(AME);


		
		
* -------------------------------------------------------- *
* --- ITT Non-violent Crime by Treatment Arm, Table S4 --- *
* -------------------------------------------------------- *;


eststo clear;
scalar drop _all;

/*	Calculate effect by group and SEs on treatment arm differences */

foreach c in prop drugs oth {;
	
	qui areg numarrest_post_`c' treatA treatB `base_covs', a(block_number) robust;
	eststo `c'_bygr;

	mat b`c' = e(b);
	scalar coefdiff`c' = b`c'[1,1] - b`c'[1,2];

	mat cov`c' = e(V);
	scalar sediff`c' = sqrt(cov`c'[1,1]+cov`c'[2,2]-(2*cov`c'[2,1]));

	eststo `c'_bygr, add(diff coefdiff`c');
	eststo `c'_bygr, add(sediff sediff`c');
	
	qui sum numarrest_post_`c' if treat==0;
	scalar cm = r(mean);
	estadd scalar CM = cm : `c'_bygr;
};

local group prop_bygr drugs_bygr oth_bygr;
estout `group' using ${regout}/TableS4.txt, replace 
	keep(treatA treatB) cells(b(star fmt(4)) 
	se(par fmt(4))) varlabels(treatA JobsOnly treatB Jobs+SEL)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(diff sediff CM);


	
	
	
* ------------------------------------------------ *
* --- Heterogeneous Violence Effects, Table S5 --- *
* ------------------------------------------------ *;	


eststo clear;
scalar drop _all;


/*	Since main effect of interaction covariate must be included, 
	remove other baseline covariates that are highly collinear 
	with main effect. Conclusions do not substantively change 
	if different covariates (or no covariates) are included */

foreach var of varlist numarrest_post_viol {;

	/*	For gender, male main effect captured in block 
	fixed effects, so use full set of baseline covariates 	*/
	
	qui areg `var' treat DI_treatbymale `base_covs', a(block_number) robust;
	eststo int_male;

	qui sum `var' if treat==0 & DI_treatbymale==0;
	scalar cm_fem = r(mean);
	qui sum `var' if treat==0 & DI_treatbymale<0;
	scalar cm_male = r(mean);
	estadd scalar CMF = cm_fem : int_male;
	estadd scalar CMM = cm_male : int_male;

	/*	For grade 12 interaction, remove age controls 
		(grade 12 dummy highly correlated with age) */ 
	
	qui areg `var' treat DI_treatby12 DI_reg_grade12 DI_frlunch 
	DI_hisp DI_reg_grade0 DI_reg_grade9 DI_reg_grade10 DI_reg_grade11 
	DI_nogrades_fa1112 DI_reg_numAs_fa1112 DI_reg_numBs_fa1112 DI_reg_numCs_fa1112 
	DI_reg_numDs_fa1112 DI_reg_numFs_fa1112 DI_att_sumsch11 DI_missing_1112 
	DI_reg_totaloutsusp_disc1112 DI_reg_totalinsusp_disc1112 DI_reg_tot_min_inc_1112 
	DI_reg_tot_sev_inc_1112 DI_reg_perc_daysabs_1112 DI_unemp DI_med_inc DI_bel_pov 
	DI_atleast_hs DI_reg_vio_cr basevict_viol_0 basevict_viol_1 basevict_nonviol_0 
	basearr_viol_0 basearr_viol_1 basearr_prop_0 basearr_prop_1  
	basearr_drugs_0 basearr_drugs_1 basearr_oth_0 basearr_oth_1, 
	a(block_number) robust;
	
	eststo int_12;
	
	qui sum `var' if treat==0 & DI_reg_grade12<0;
	scalar cm_not12 = r(mean);
	qui sum `var' if treat==0 & DI_reg_grade12>0;
	scalar cm_12 = r(mean);
	estadd scalar CMnot12 = cm_not12 : int_12;
	estadd scalar CM12 = cm_12 : int_12;
	
	
	/*	For prior violent arrest interaction, remove number of
		baseline violent-crime arrests */
	
	qui areg `var' treat treatbyhaspriorviol everarrest_pre_viol
	DI_frlunch DI_age_15to16 DI_age_16to17 DI_age_17to18 
	DI_age_18up DI_hisp DI_reg_grade0 DI_reg_grade9 
	DI_reg_grade10 DI_reg_grade11 DI_reg_grade12 DI_nogrades_fa1112 
	DI_reg_numAs_fa1112 DI_reg_numBs_fa1112 DI_reg_numCs_fa1112 
	DI_reg_numDs_fa1112 DI_reg_numFs_fa1112 DI_att_sumsch11 
	DI_missing_1112 DI_reg_totaloutsusp_disc1112 DI_reg_totalinsusp_disc1112 
	DI_reg_tot_min_inc_1112 DI_reg_tot_sev_inc_1112 DI_reg_perc_daysabs_1112
	DI_unemp DI_med_inc DI_bel_pov DI_atleast_hs DI_reg_vio_cr 
	basevict_viol_0 basevict_viol_1 basevict_nonviol_0 basearr_prop_0 
	basearr_prop_1  basearr_drugs_0,a(block_number) robust;
	
	eststo int_viol;

	qui sum `var' if treat==0 & everarrest_pre_viol==0;
	scalar cm_noviol = r(mean);
	qui sum `var' if treat==0 & everarrest_pre_viol==1;
	scalar cm_viol = r(mean);	
	estadd scalar CMnv = cm_noviol : int_viol;
	estadd scalar CMv = cm_viol : int_viol;
	
};
	
estout int_male using ${regout}/TableS5.txt, replace keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) ;
		
estout int_male using ${regout}/TableS5.txt, append keep(DI_treatbymale) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(DI_treatbymale Treat*Male)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CMF CMM);	
	
estout int_12 using ${regout}/TableS5.txt, append keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) ;
		
estout int_12 using ${regout}/TableS5.txt, append keep(DI_treatby12) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(DI_treatby12 Treat*Grade12)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CMnot12 CM12);
		
estout int_viol using ${regout}/TableS5.txt, append keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) ;
		
estout int_viol using ${regout}/TableS5.txt, append keep(treatbyhaspriorviol) 
	cells(b(star fmt(4)) se(par fmt(4))) 
	varlabels(treatbyhaspriorviol Treat*HasPriorViolArrest)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CMnv CMv);	
		
		


	

* ---------------------------------------------------------- *
* --- ITT & TOT Victimization & Total Violence, Table S6 --- *
* ---------------------------------------------------------- *;

eststo clear;
scalar drop _all;

foreach t in vict crime {;
	foreach c in viol {;

		qui areg num`t'_post_`c' treat `base_covs' , a(block_number) robust;
		eststo ITT`t'`c';
	
		qui sum num`t'_post_`c' if treat==0;
		scalar cm`t'`c' = r(mean);
		estadd scalar CM = cm`t'`c' : ITT`t'`c';

		qui ivregress 2sls num`t'_post_`c' _Iblock* `base_covs' 
			(participated = treat), robust;
		eststo TOT`t'`c';
		local b`t'`c'=_b[participated];
	
		qui sum num`t'_post_`c' if treat==1 & participated==1;
		local tp=r(mean);
		scalar ccm`t'`c'=`tp' - `b`t'`c'';
		estadd scalar CCM = ccm`t'`c' : TOT`t'`c';

	};
};

estout ITTvictviol using ${regout}/TableS6.txt, replace keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CM);
		
estout TOTvictviol using ${regout}/TableS6.txt, append keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);
	
estout ITTcrimeviol using ${regout}/TableS6.txt, append keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CM);
		
estout TOTcrimeviol using ${regout}/TableS6.txt, append keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);	



	
	
* ------------------------------------- *
* --- ITT & TOT Schooling, Table S7 --- *
* ------------------------------------- *;

eststo clear;
scalar drop _all;

/*	Note that control means for de-identified variables
	will not match those reported in the paper */

/*	School regressions do not use 12th graders since the majority 
	of their school outcomes don't exist in the following year
	(they graduate).  */
	
foreach var of varlist DI_everattend_AY1213_v1 DI_everattend_su12 
	DI_everattend_su13 DI_dayspres_AY1213 DI_dayspres_AY1213_v1 
	DI_dayspres_AY1213_v2 DI_GPA_AY1213 DI_GPA_AY1213_v1 DI_GPA_AY1213_v2 {;
 
	qui areg `var' treat `base_covs' if DI_reg_grade12<0, 
		a(block_number) robust;
	eststo ITT`var';
	
	qui sum `var' if DI_reg_grade12<0 & treat==0;
	scalar cm`var' = r(mean);
	estadd scalar CM = cm`var' : ITT`var';

	qui ivregress 2sls `var' _Iblock* `base_covs' 
		(participated = treat) if DI_reg_grade12<0, robust;
	eststo TOT`var';
	local b`var'=_b[participated];
	
	qui sum `var' if DI_reg_grade12<0 & treat==1 & participated==1;
	local tp=r(mean);
	scalar ccm`var'=`tp' - `b`var'';
	estadd scalar CCM = ccm`var' : TOT`var';

};



local ITTattend ITTDI_everattend_AY1213_v1 ITTDI_everattend_su12 
	ITTDI_everattend_su13;
estout `ITTattend' using ${regout}/TableS7.txt, replace keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CM);

local TOTattend TOTDI_everattend_AY1213_v1 TOTDI_everattend_su12 
	TOTDI_everattend_su13;	
estout `TOTattend' using ${regout}/TableS7.txt, append keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);		
	
local ITTdays ITTDI_dayspres_AY1213 ITTDI_dayspres_AY1213_v1 
	ITTDI_dayspres_AY1213_v2;
estout `ITTdays' using ${regout}/TableS7.txt, append keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CM);
	
local TOTdays TOTDI_dayspres_AY1213 TOTDI_dayspres_AY1213_v1 
	TOTDI_dayspres_AY1213_v2;
estout `TOTdays' using ${regout}/TableS7.txt, append keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);	
	
local ITTgpa ITTDI_GPA_AY1213 ITTDI_GPA_AY1213_v1 ITTDI_GPA_AY1213_v2;
estout `ITTgpa' using ${regout}/TableS7.txt, append keep(treat) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(treat Treatment)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CM);	
	
local TOTgpa TOTDI_GPA_AY1213 TOTDI_GPA_AY1213_v1 TOTDI_GPA_AY1213_v2;
estout `TOTgpa' using ${regout}/TableS7.txt, append keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01) stat(CCM);	
	


	

* ---------------------------------------- *
* --- Benefit-Cost Estimates, Table S8 --- *
* ---------------------------------------- *;	

eststo clear;
scalar drop _all;		

/*	Use TOT since cost of program is per participant, not
	per randomly-assigned youth	*/
	
foreach var of varlist DI_totcost_1 DI_totcost_2 DI_totcost_3 
	DI_totcost_1nofatal {;	

	qui ivregress 2sls `var' _Iblock* `base_covs' 
		(participated = treat), robust;
	eststo TOT`var';
	
};
				
local TOTcost TOTDI_totcost_1 TOTDI_totcost_2 TOTDI_totcost_3 
	TOTDI_totcost_1nofatal;	
estout `TOTcost' using ${regout}/TableS8.txt, replace keep(participated) 
	cells(b(star fmt(4)) se(par fmt(4))) varlabels(participated TOT)
	starlevels(* 0.10 ** 0.05 *** 0.01);	
	
	
	

	
	
log close;



