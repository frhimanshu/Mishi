function parseEmoji(emojiString) {
    if (!emojiString) return undefined;
    
    if (typeof emojiString !== 'string') {
        return emojiString;
    }

    const match = emojiString.match(/^<(a)?:([a-zA-Z0-9_]+):(\d+)>$/);
    
    if (match) {
        return {
            name: match[2],
            id: match[3],
            animated: !!match[1]
        };
    }

    return emojiString;
}

module.exports = { parseEmoji };
