// Who a practice paper is for, online (`online_papers`) and OMR
// (`practice_papers`) alike: everyone, a class and/or target year, chosen
// students, or (online only) whoever is sent the link.

// class_filter value of a paper that is on nobody's dashboard: students reach it
// only through the link the admin sends them.
export const LINK_ONLY = 'Link only'

export const AUDIENCE_SQL = '12_paper_audience.sql'

/** 'all' | 'class' | 'students' | 'link' */
export function audienceMode(paper) {
  if (paper.student_ids) return 'students'
  if (paper.class_filter === LINK_ONLY) return 'link'
  return paper.class_filter || paper.target_year ? 'class' : 'all'
}

/** "Class 12 · Target 2027", "5 chosen students", ... */
export function audienceText(paper) {
  const n = paper.student_ids?.length
  return {
    all: 'All students',
    class: [paper.class_filter, paper.target_year && `Target ${paper.target_year}`].filter(Boolean).join(' · '),
    students: `${n} chosen student${n === 1 ? '' : 's'}`,
    link: 'Only with the link',
  }[audienceMode(paper)]
}

/** Is this paper shown on this student's dashboard? */
export function paperIsFor(paper, student) {
  if (paper.student_ids) return paper.student_ids.includes(student.id)
  if (paper.medium && paper.medium !== (student.medium || 'en')) return false   // OMR papers have no medium
  if (paper.class_filter && paper.class_filter !== student.class) return false
  if (paper.target_year && String(paper.target_year) !== String(student.neet_year || '')) return false
  return true
}

/** May this student take the paper, when they open its link? */
export const canOpenPaper = (paper, student) => audienceMode(paper) === 'link' || paperIsFor(paper, student)
