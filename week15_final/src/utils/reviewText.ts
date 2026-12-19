/** TMDB review text cleaned for a pull quote: no links, Markdown or rating boilerplate. */
export function cleanReviewText(text: string): string {
    return text
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')          // [label](url) -> label
        .replace(/https?:\/\/\S+/g, '')
        .replace(/FULL SPOILER-FREE REVIEW @/i, '')
        .replace(/Rating:\s*[A-Z+-]+\s*"?/i, '')
        .replace(/\*+/g, '')                               // **bold** / *italic*
        .replace(/(^|\s)_+|_+(?=\s|$|[.,!?;:])/g, '$1')    // _italic_ (not snake_case)
        .replace(/^["\s]+/, '');
}
