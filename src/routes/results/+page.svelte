<script>
    import { onMount } from 'svelte';
    import { slide } from 'svelte/transition';
    import { getActiveScholarship } from '$lib/siteData';
    import { getPublishedResults } from '$lib/publishedResults';

    let resultsData = [];
    let expandedSections = new Set();
    let loading = true;
    let showResults = false;
    let year = '';

    const classes = ['৪র্থ', '৫ম', '৬ষ্ঠ', '৭ম', '৮ম', '৯ম', '১০ম'];
    const categories = [
      { key: 'talentpool', label: 'Talentpool' },
      { key: 'general', label: 'General' },
      { key: 'special', label: 'Special' }
    ];

    const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    const toBn = (v) => String(v).replace(/[0-9]/g, (d) => bnDigits[d]);

    onMount(async () => {
      try {
        const scholarship = await getActiveScholarship();
        year = scholarship?.year || scholarship?.id || '';
        if (year) {
          const published = await getPublishedResults(year);
          if (published?.visible) {
            resultsData = published.items || [];
            showResults = true;
          }
        }
      } catch (error) {
        console.error('Error loading results:', error);
      } finally {
        loading = false;
      }
    });

    function toggleSection(classLevel) {
      if (expandedSections.has(classLevel)) {
        expandedSections.delete(classLevel);
      } else {
        expandedSections.add(classLevel);
      }
      expandedSections = expandedSections; // trigger reactivity
    }

    function getResultsByClassAndCategory(classLevel, category) {
      return resultsData.filter(result =>
        result.class === classLevel &&
        result.category === category
      );
    }
</script>

<svelte:head>
  <title>ফলাফল - কিশোরকণ্ঠ পাঠক ফোরাম</title>
</svelte:head>

<div class="max-w-7xl mx-auto px-4 py-12">
  <section class="text-center mb-12">
    <span class="section-eyebrow">ফলাফল</span>
    <h1 class="text-4xl md:text-5xl font-extrabold text-primary-900 mb-4 tracking-tight">মেধাবৃত্তি পরীক্ষার ফলাফল{year ? ` - ${toBn(year)}` : ''}</h1>
  </section>

  {#if loading}
    <div class="text-center py-16">
      <div class="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-700 mx-auto"></div>
    </div>
  {:else if !showResults}
    <div class="bg-white rounded-xl shadow-card border border-primary-100/60 px-6 py-16 text-center">
      <p class="text-2xl md:text-3xl font-bold text-primary-900">ফলাফল শীঘ্রই প্রকাশিত হবে</p>
      <p class="text-gray-500 mt-3">অনুগ্রহ করে কিছুদিন পর আবার দেখুন।</p>
    </div>
  {:else}
  <div class="space-y-4">
    {#each classes as classLevel}
      <div class="bg-white rounded-xl shadow-card border border-primary-100/60 overflow-hidden transition-shadow hover:shadow-card-lg">
        <button
          class="w-full px-6 py-5 text-left bg-white hover:bg-primary-50/50 transition-colors flex justify-between items-center"
          on:click={() => toggleSection(classLevel)}
        >
          <div>
            <span class="text-xl font-bold text-primary-900">{classLevel} শ্রেণি</span>
            <span class="text-sm text-gray-500 ml-3">
              (মোট: {resultsData.filter(r => r.class === classLevel).length} জন)
            </span>
          </div>
          <span class="transform transition-transform duration-300 text-secondary-600" class:rotate-180={expandedSections.has(classLevel)}>
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
          </span>
        </button>

        {#if expandedSections.has(classLevel)}
          <div transition:slide={{ duration: 300 }} class="divide-y divide-gray-100 border-t border-gray-100">
            {#each categories as { key: category, label }}
              <div class="p-6">
                <h3 class="text-xl font-semibold text-secondary-600 mb-4">
                  {label}
                  <span class="text-base font-normal text-gray-500 ml-2">
                    ({getResultsByClassAndCategory(classLevel, category).length} জন)
                  </span>
                </h3>
                
                {#if getResultsByClassAndCategory(classLevel, category).length === 0}
                  <p class="text-gray-500 italic text-center py-6">
                    এই বিভাগে কোন ফলাফল প্রকাশিত হয়নি
                  </p>
                {:else}
                  <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
                    {#each getResultsByClassAndCategory(classLevel, category) as result}
                      <div class="bg-primary-50 text-primary-900 font-semibold p-3 text-center rounded-md border border-primary-100 text-base">
                        {result.roll}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
  {/if}
</div>
