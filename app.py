from flask import Flask, request, jsonify, render_template
import calculator

app = Flask(__name__)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/eval', methods=['POST'])
def evaluate_expr():
    data = request.get_json(silent=True) or {}
    expr = data.get('expr')
    if expr is None:
        return jsonify({'error': 'Missing "expr" field'}), 400
    try:
        result = calculator.evaluate(expr)
        return jsonify({'result': result, 'error': None})
    except Exception as e:
        return jsonify({'result': None, 'error': str(e)}), 400


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=False)
