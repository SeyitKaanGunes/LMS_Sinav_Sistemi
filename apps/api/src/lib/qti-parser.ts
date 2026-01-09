import { XMLParser } from 'fast-xml-parser';

/**
 * QTI 2.1 Parser
 * Parse QTI XML and convert to LMS question format
 */
export class QTIParser {
    private parser: XMLParser;

    constructor() {
        this.parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_',
            textNodeName: '_text',
            parseAttributeValue: true,
        });
    }

    /**
     * Parse QTI XML file
     */
    parseQTI(xmlString: string) {
        try {
            const parsed = this.parser.parse(xmlString);

            // Handle both assessmentTest and standalone assessmentItem
            if (parsed.assessmentTest) {
                return this.parseAssessmentTest(parsed.assessmentTest);
            } else if (parsed.assessmentItem) {
                return this.parseAssessmentItem(parsed.assessmentItem);
            }

            throw new Error('Invalid QTI format: No assessmentTest or assessmentItem found');
        } catch (error) {
            console.error('QTI parsing error:', error);
            throw new Error(`Failed to parse QTI: ${error.message}`);
        }
    }

    /**
     * Parse assessment test (quiz)
     */
    private parseAssessmentTest(test: any) {
        const title = test['@_title'] || 'Imported Quiz';
        const identifier = test['@_identifier'];

        // Extract questions from sections
        const sections = this.ensureArray(test.testPart?.assessmentSection);
        const questions: any[] = [];

        for (const section of sections) {
            const items = this.ensureArray(section.assessmentItemRef || section.assessmentItem);

            for (const item of items) {
                const question = this.parseAssessmentItem(item);
                if (question) {
                    questions.push(question);
                }
            }
        }

        return {
            title,
            identifier,
            questions,
        };
    }

    /**
     * Parse individual assessment item (question)
     */
    private parseAssessmentItem(item: any) {
        const identifier = item['@_identifier'];
        const title = item['@_title'];

        // Get interaction type
        const itemBody = item.itemBody;
        if (!itemBody) return null;

        // Determine question type
        if (itemBody.choiceInteraction) {
            return this.parseChoiceInteraction(item);
        } else if (itemBody.textEntryInteraction) {
            return this.parseTextEntry(item);
        } else if (itemBody.extendedTextInteraction) {
            return this.parseExtendedText(item);
        } else if (itemBody.matchInteraction) {
            return this.parseMatchInteraction(item);
        } else if (itemBody.orderInteraction) {
            return this.parseOrderInteraction(item);
        }

        return null;
    }

    /**
     * Parse choice interaction (MCQ)
     */
    private parseChoiceInteraction(item: any) {
        const interaction = item.itemBody.choiceInteraction;
        const prompt = this.extractText(interaction.prompt);
        const maxChoices = interaction['@_maxChoices'] || 1;

        // Extract choices
        const choices = this.ensureArray(interaction.simpleChoice);
        const options = choices.map((c: any) => this.extractText(c));

        // Get correct answer
        const responseDeclaration = item.responseDeclaration;
        const correctResponse = responseDeclaration?.correctResponse;
        const values = this.ensureArray(correctResponse?.value);

        // Map identifiers to indices
        const answer = values.map((v: any) => {
            const identifier = typeof v === 'string' ? v : v._text;
            return choices.findIndex((c: any) => c['@_identifier'] === identifier);
        }).filter((i: number) => i !== -1);

        return {
            type: maxChoices > 1 ? 'MULTI_CHOICE' : 'SINGLE_CHOICE',
            prompt,
            options,
            answer: maxChoices > 1 ? answer : answer[0],
            points: 1,
        };
    }

    /**
     * Parse text entry (fill in blank)
     */
    private parseTextEntry(item: any) {
        const interaction = item.itemBody.textEntryInteraction;
        const prompt = this.extractText(item.itemBody);

        // Get correct answer
        const responseDeclaration = item.responseDeclaration;
        const correctResponse = responseDeclaration?.correctResponse;
        const answer = this.extractText(correctResponse?.value);

        return {
            type: 'FILL_BLANK',
            prompt,
            answer,
            points: 1,
        };
    }

    /**
     * Parse extended text (essay)
     */
    private parseExtendedText(item: any) {
        const interaction = item.itemBody.extendedTextInteraction;
        const prompt = this.extractText(item.itemBody);

        return {
            type: 'LONG_ANSWER',
            prompt,
            points: 1,
        };
    }

    /**
     * Parse match interaction
     */
    private parseMatchInteraction(item: any) {
        const interaction = item.itemBody.matchInteraction;
        const prompt = this.extractText(interaction.prompt);

        // Extract pairs
        const sourceSet = this.ensureArray(interaction.simpleAssociableChoice);
        const pairs = sourceSet.map((s: any) => ({
            left: this.extractText(s),
            right: '', // QTI matching is complex, simplified here
        }));

        return {
            type: 'MATCHING',
            prompt,
            pairs,
            points: 1,
        };
    }

    /**
     * Parse order interaction
     */
    private parseOrderInteraction(item: any) {
        const interaction = item.itemBody.orderInteraction;
        const prompt = this.extractText(interaction.prompt);

        const choices = this.ensureArray(interaction.simpleChoice);
        const items = choices.map((c: any) => this.extractText(c));

        return {
            type: 'ORDERING',
            prompt,
            items,
            correctOrder: items, // Simplified - should parse from responseDeclaration
            points: 1,
        };
    }

    /**
     * Extract text from node
     */
    private extractText(node: any): string {
        if (!node) return '';
        if (typeof node === 'string') return node;
        if (node._text) return node._text;
        if (Array.isArray(node)) return node.map(n => this.extractText(n)).join(' ');

        // Recursively extract text from children
        let text = '';
        for (const key in node) {
            if (key !== '@_identifier' && key !== '@_responseIdentifier') {
                const value = node[key];
                if (typeof value === 'string') {
                    text += value + ' ';
                } else if (value._text) {
                    text += value._text + ' ';
                }
            }
        }
        return text.trim();
    }

    /**
     * Ensure value is array
     */
    private ensureArray(value: any): any[] {
        if (!value) return [];
        return Array.isArray(value) ? value : [value];
    }
}
